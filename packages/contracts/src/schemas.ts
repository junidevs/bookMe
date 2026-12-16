/**
 * Public API schemas. The API validates requests with them and the browser validates responses.
 * Written with `zod/mini` so widgets stay small; full Zod accepts them too (Standard Schema).
 * Public contract: fields may be added, never removed or changed.
 */
import * as z from 'zod/mini';

export const langSchema = z.enum(['pl', 'en']);
export type Lang = z.infer<typeof langSchema>;

export const localizedTextSchema = z.object({
  pl: z.string(),
  en: z.string(),
});
export type LocalizedText = z.infer<typeof localizedTextSchema>;

export const slugSchema = z
  .string()
  .check(z.minLength(1), z.maxLength(63), z.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/));

/** Icon of a service, drawn by `serviceIcons` in `@bookme/ui`. */
export const serviceIconSchema = z.enum(['haircut', 'colouring', 'blowDry']);
export type ServiceIcon = z.infer<typeof serviceIconSchema>;

export const serviceSchema = z.object({
  id: z.uuid(),
  name: localizedTextSchema,
  icon: serviceIconSchema,
  durationMinutes: z.int().check(z.gte(5), z.lte(600)),
  /** Price in the smallest unit of the currency, e.g. grosze. */
  priceMinor: z.int().check(z.gte(0)),
  currency: z.string().check(z.length(3)),
});
export type Service = z.infer<typeof serviceSchema>;

/** `HH:MM` in the local time of the business. */
export const clockTimeSchema = z.string().check(z.regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/));

export const openingHoursSchema = z.object({
  /** ISO weekday: 1 is Monday, 7 is Sunday. */
  weekday: z.int().check(z.gte(1), z.lte(7)),
  opens: clockTimeSchema,
  closes: clockTimeSchema,
});
export type OpeningHours = z.infer<typeof openingHoursSchema>;

export const businessSchema = z.object({
  slug: slugSchema,
  name: z.string(),
  timeZone: z.string(),
  openingHours: z.array(openingHoursSchema),
  services: z.array(serviceSchema),
});
export type Business = z.infer<typeof businessSchema>;

export const businessParamsSchema = z.object({ slug: slugSchema });

/** `YYYY-MM-DD` in the time zone of the business. */
export const isoDateSchema = z.iso.date();

export const slotsQuerySchema = z.object({
  serviceId: z.uuid(),
  date: isoDateSchema,
});
export type SlotsQuery = z.infer<typeof slotsQuerySchema>;

export const slotSchema = z.object({
  /** UTC, e.g. 2026-12-17T09:30:00.000Z. */
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  free: z.boolean(),
});
export type Slot = z.infer<typeof slotSchema>;

export const slotsResponseSchema = z.object({
  date: isoDateSchema,
  timeZone: z.string(),
  serviceId: z.uuid(),
  slots: z.array(slotSchema),
});
export type SlotsResponse = z.infer<typeof slotsResponseSchema>;

export const nextSlotsQuerySchema = z.object({
  limit: z.optional(z.coerce.number().check(z.int(), z.gte(1), z.lte(10))),
});

/** The nearest free slots of every service, for the "next free slots" list. */
export const nextSlotsResponseSchema = z.object({
  timeZone: z.string(),
  services: z.array(
    z.object({
      serviceId: z.uuid(),
      slots: z.array(z.object({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime() })),
    }),
  ),
});
export type NextSlotsResponse = z.infer<typeof nextSlotsResponseSchema>;

export const customerSchema = z.object({
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(100)),
  email: z.email().check(z.maxLength(254)),
});

/** Unknown fields are dropped, so they can never reach the database. */
export const createBookingSchema = z.object({
  serviceId: z.uuid(),
  startsAt: z.iso.datetime(),
  customer: customerSchema,
  lang: z.optional(langSchema),
});
export type CreateBooking = z.infer<typeof createBookingSchema>;

export const bookingStatusSchema = z.enum(['confirmed', 'cancelled']);

/** What the public API says about a booking: no customer data. */
export const bookingSchema = z.object({
  id: z.uuid(),
  serviceId: z.uuid(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  status: bookingStatusSchema,
});
export type Booking = z.infer<typeof bookingSchema>;

/** Header that makes `POST /bookings` safe to retry. */
export const idempotencyKeySchema = z
  .string()
  .check(z.minLength(8), z.maxLength(128), z.regex(/^[A-Za-z0-9_-]+$/));

export const reviewSchema = z.object({
  id: z.uuid(),
  author: z.string(),
  rating: z.int().check(z.gte(1), z.lte(5)),
  text: z.string(),
  createdAt: z.iso.datetime(),
});
export type Review = z.infer<typeof reviewSchema>;

export const reviewsResponseSchema = z.object({
  average: z.number(),
  count: z.int(),
  reviews: z.array(reviewSchema),
});
export type ReviewsResponse = z.infer<typeof reviewsResponseSchema>;

export const meResponseSchema = z.object({
  user: z.object({ name: z.string(), email: z.string() }),
  business: z.nullable(
    z.object({
      slug: slugSchema,
      name: z.string(),
      timeZone: z.string(),
      /** Owner manages the team; staff see the agenda and cancel visits. */
      role: z.optional(z.enum(['owner', 'staff'])),
    }),
  ),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

export const panelBookingsQuerySchema = z.object({
  /** First day, `YYYY-MM-DD` in the time zone of the business. Today when omitted. */
  from: z.optional(isoDateSchema),
  days: z.optional(z.coerce.number().check(z.int(), z.gte(1), z.lte(31))),
  limit: z.optional(z.coerce.number().check(z.int(), z.gte(1), z.lte(200))),
});
export type PanelBookingsQuery = z.infer<typeof panelBookingsQuerySchema>;

export const panelBookingSchema = z.object({
  id: z.uuid(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  status: bookingStatusSchema,
  service: z.object({ id: z.uuid(), name: localizedTextSchema }),
  customer: z.object({ name: z.string(), email: z.string() }),
});
export type PanelBooking = z.infer<typeof panelBookingSchema>;

export const panelBookingsResponseSchema = z.object({
  timeZone: z.string(),
  bookings: z.array(panelBookingSchema),
  /** True when `limit` cut the list. */
  truncated: z.boolean(),
});
export type PanelBookingsResponse = z.infer<typeof panelBookingsResponseSchema>;

export const bookingIdParamsSchema = z.object({ id: z.uuid() });

export const staffRoleSchema = z.enum(['owner', 'staff']);
export type StaffRole = z.infer<typeof staffRoleSchema>;

/** The owner invites by e-mail; the first sign-in with that verified address joins the salon. */
export const createInvitationSchema = z.object({
  email: z.email().check(z.maxLength(254)),
});
export type CreateInvitation = z.infer<typeof createInvitationSchema>;

export const invitationSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});
export type Invitation = z.infer<typeof invitationSchema>;

export const teamMemberSchema = z.object({
  userId: z.uuid(),
  name: z.string(),
  email: z.string(),
  role: staffRoleSchema,
  since: z.iso.datetime(),
});
export type TeamMember = z.infer<typeof teamMemberSchema>;

export const teamResponseSchema = z.object({
  members: z.array(teamMemberSchema),
  invitations: z.array(invitationSchema),
});
export type TeamResponse = z.infer<typeof teamResponseSchema>;

export const userIdParamsSchema = z.object({ userId: z.uuid() });

export const errorCodes = [
  'validation_failed',
  'not_found',
  'slot_taken',
  'slot_unavailable',
  'idempotency_conflict',
  'unauthorized',
  'forbidden',
  'rate_limited',
  'payload_too_large',
  'internal',
  'already_member',
  'limit_reached',
] as const;
export const errorCodeSchema = z.enum(errorCodes);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorResponseSchema = z.object({
  error: errorCodeSchema,
  issues: z.optional(z.array(z.object({ path: z.string(), message: z.string() }))),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
