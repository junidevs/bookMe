/**
 * A mock of the public API for widget tests and offline work. It follows the same rules as the
 * real API: slots from opening hours, `slot_taken` on a second booking, idempotency keys.
 */
import { http, HttpResponse, type HttpHandler } from 'msw/http';
import { demoBusiness, demoReviews } from '../demo.ts';
import {
  createBookingSchema,
  idempotencyKeySchema,
  slotsQuerySchema,
  type Booking,
  type Business,
} from '../schemas.ts';
import { addDays, buildSlots, localDate, type Interval } from '../time.ts';

export interface MockOptions {
  /** Prefix of API URLs, e.g. `http://localhost:3000`. Any origin by default. */
  origin?: string;
  business?: Business;
  now?: () => Date;
}

export interface MockApi {
  handlers: HttpHandler[];
  bookings: Booking[];
  reset(): void;
}

const notFound = () => HttpResponse.json({ error: 'not_found' }, { status: 404 });
const invalid = () => HttpResponse.json({ error: 'validation_failed' }, { status: 400 });

export function createMockApi(options: MockOptions = {}): MockApi {
  const origin = options.origin ?? '*';
  const business: Business = options.business ?? (structuredClone(demoBusiness) as Business);
  const now = options.now ?? (() => new Date());
  const bookings: Booking[] = [];
  const byKey = new Map<string, Booking>();
  const base = `${origin}/api/v1/businesses/:slug`;

  const taken = (): Interval[] =>
    bookings
      .filter((b) => b.status === 'confirmed')
      .map((b) => ({ startsAt: new Date(b.startsAt), endsAt: new Date(b.endsAt) }));

  const handlers: HttpHandler[] = [
    http.get(base, ({ params }) =>
      params['slug'] === business.slug ? HttpResponse.json(business) : notFound(),
    ),
    http.get(`${base}/slots/next`, ({ params }) => {
      if (params['slug'] !== business.slug) return notFound();
      const today = localDate(now(), business.timeZone);
      return HttpResponse.json({
        timeZone: business.timeZone,
        services: business.services.map((service) => {
          const slots: { startsAt: string; endsAt: string }[] = [];
          for (let d = 0; d < 14 && slots.length < 3; d++) {
            for (const slot of buildSlots({
              date: addDays(today, d),
              timeZone: business.timeZone,
              openingHours: business.openingHours,
              durationMinutes: service.durationMinutes,
              taken: taken(),
              now: now(),
            })) {
              if (slot.free && slots.length < 3) {
                slots.push({ startsAt: slot.startsAt, endsAt: slot.endsAt });
              }
            }
          }
          return { serviceId: service.id, slots };
        }),
      });
    }),
    http.get(`${base}/slots`, ({ params, request }) => {
      if (params['slug'] !== business.slug) return notFound();
      const url = new URL(request.url);
      const query = slotsQuerySchema.safeParse(Object.fromEntries(url.searchParams));
      if (!query.success) return invalid();
      const service = business.services.find((s) => s.id === query.data.serviceId);
      if (!service) return notFound();
      return HttpResponse.json({
        date: query.data.date,
        timeZone: business.timeZone,
        serviceId: service.id,
        slots: buildSlots({
          date: query.data.date,
          timeZone: business.timeZone,
          openingHours: business.openingHours,
          durationMinutes: service.durationMinutes,
          taken: taken(),
          now: now(),
        }),
      });
    }),
    http.post(`${base}/bookings`, async ({ params, request }) => {
      if (params['slug'] !== business.slug) return notFound();
      const body = createBookingSchema.safeParse(await request.json().catch(() => null));
      if (!body.success) return invalid();
      const keyHeader = request.headers.get('idempotency-key');
      if (keyHeader !== null && !idempotencyKeySchema.safeParse(keyHeader).success) {
        return invalid();
      }
      const previous = keyHeader ? byKey.get(keyHeader) : undefined;
      if (previous) return HttpResponse.json(previous, { status: 201 });
      const service = business.services.find((s) => s.id === body.data.serviceId);
      if (!service) return notFound();
      const startsAt = new Date(body.data.startsAt);
      const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);
      const clash = taken().some(
        (b) => b.startsAt.getTime() < endsAt.getTime() && b.endsAt.getTime() > startsAt.getTime(),
      );
      if (clash) return HttpResponse.json({ error: 'slot_taken' }, { status: 409 });
      const booking: Booking = {
        id: crypto.randomUUID(),
        serviceId: service.id,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        status: 'confirmed',
      };
      bookings.push(booking);
      if (keyHeader) byKey.set(keyHeader, booking);
      return HttpResponse.json(booking, { status: 201 });
    }),
    http.get(`${base}/reviews`, ({ params }) => {
      if (params['slug'] !== business.slug) return notFound();
      const count = demoReviews.length;
      const average = demoReviews.reduce((sum, r) => sum + r.rating, 0) / count;
      return HttpResponse.json({ average, count, reviews: demoReviews });
    }),
  ];

  return {
    handlers,
    bookings,
    reset() {
      bookings.length = 0;
      byKey.clear();
    },
  };
}
