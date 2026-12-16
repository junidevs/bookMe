/**
 * A small API client shared by widgets, the page and the panel. Responses are checked with the
 * same schemas the API uses. Only safe (GET) requests are retried, with backoff and jitter.
 */
import * as z from 'zod/mini';
import {
  bookingSchema,
  businessSchema,
  errorResponseSchema,
  invitationSchema,
  meResponseSchema,
  nextSlotsResponseSchema,
  panelBookingSchema,
  panelBookingsResponseSchema,
  reviewsResponseSchema,
  slotsResponseSchema,
  teamResponseSchema,
  type Booking,
  type Business,
  type CreateBooking,
  type CreateInvitation,
  type Invitation,
  type ErrorCode,
  type MeResponse,
  type NextSlotsResponse,
  type PanelBooking,
  type PanelBookingsQuery,
  type PanelBookingsResponse,
  type ReviewsResponse,
  type SlotsQuery,
  type SlotsResponse,
  type TeamResponse,
} from './schemas.ts';

export class ApiError extends Error {
  readonly code: ErrorCode | 'network' | 'invalid_response';
  readonly status: number;
  constructor(code: ApiError['code'], status: number) {
    super(`API error ${status}: ${code}`);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

export interface ClientOptions {
  /** Origin of the API, e.g. `https://api.example.com`. Empty means the same origin. */
  baseUrl?: string;
  fetch?: typeof fetch;
  /** Per attempt, in ms. */
  timeout?: number;
  /** Retries of safe requests after the first attempt. */
  retries?: number;
  credentials?: RequestCredentials;
  /** Sent with every request, e.g. the client's address when a server calls on its behalf. */
  headers?: Record<string, string>;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Full jitter: a random wait up to an exponentially growing cap. */
export function backoff(attempt: number, base = 250, cap = 4000): number {
  return Math.random() * Math.min(cap, base * 2 ** attempt);
}

function retryAfter(response: Response): number | null {
  const value = response.headers.get('retry-after');
  if (!value) return null;
  const seconds = Number(value);
  return Number.isFinite(seconds) ? Math.min(seconds * 1000, 10_000) : null;
}

const business = (slug: string): string => `/api/v1/businesses/${encodeURIComponent(slug)}`;

export function createClient(options: ClientOptions = {}) {
  const baseUrl = (options.baseUrl ?? '').replace(/\/$/, '');
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const timeout = options.timeout ?? 8000;
  const retries = options.retries ?? 2;
  const credentials = options.credentials ?? 'omit';

  async function request<T>(
    schema: z.ZodMiniType<T>,
    path: string,
    init: { method?: 'GET' | 'POST'; body?: unknown; headers?: Record<string, string> } = {},
  ): Promise<T> {
    const method = init.method ?? 'GET';
    const safe = method === 'GET';
    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        response = await doFetch(`${baseUrl}${path}`, {
          method,
          credentials,
          headers: {
            accept: 'application/json',
            ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
            ...options.headers,
            ...init.headers,
          },
          body: init.body === undefined ? undefined : JSON.stringify(init.body),
          signal: AbortSignal.timeout(timeout),
        });
      } catch {
        if (safe && attempt < retries) {
          await sleep(backoff(attempt));
          continue;
        }
        throw new ApiError('network', 0);
      }
      if (safe && attempt < retries && (response.status === 429 || response.status >= 500)) {
        await sleep(retryAfter(response) ?? backoff(attempt));
        continue;
      }
      const json: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const error = errorResponseSchema.safeParse(json);
        throw new ApiError(error.success ? error.data.error : 'internal', response.status);
      }
      const parsed = schema.safeParse(json);
      if (!parsed.success) throw new ApiError('invalid_response', response.status);
      return parsed.data;
    }
  }

  return {
    getBusiness: (slug: string): Promise<Business> => request(businessSchema, business(slug)),
    getSlots: (slug: string, query: SlotsQuery): Promise<SlotsResponse> =>
      request(
        slotsResponseSchema,
        `${business(slug)}/slots?${new URLSearchParams({ serviceId: query.serviceId, date: query.date })}`,
      ),
    getNextSlots: (slug: string, limit = 3): Promise<NextSlotsResponse> =>
      request(nextSlotsResponseSchema, `${business(slug)}/slots/next?limit=${limit}`),
    createBooking: (slug: string, body: CreateBooking, idempotencyKey?: string): Promise<Booking> =>
      request(bookingSchema, `${business(slug)}/bookings`, {
        method: 'POST',
        body,
        headers: idempotencyKey ? { 'idempotency-key': idempotencyKey } : {},
      }),
    getReviews: (slug: string): Promise<ReviewsResponse> =>
      request(reviewsResponseSchema, `${business(slug)}/reviews`),
    me: (): Promise<MeResponse> => request(meResponseSchema, '/api/auth/me'),
    logout: (): Promise<{ ok: boolean }> =>
      request(z.object({ ok: z.boolean() }), '/api/auth/logout', { method: 'POST' }),
    panelBookings: (query: PanelBookingsQuery = {}): Promise<PanelBookingsResponse> => {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) params.set(key, String(value));
      }
      return request(panelBookingsResponseSchema, `/api/v1/panel/bookings?${params}`);
    },
    cancelBooking: (id: string): Promise<PanelBooking> =>
      request(panelBookingSchema, `/api/v1/panel/bookings/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
      }),
    team: (): Promise<TeamResponse> => request(teamResponseSchema, '/api/v1/panel/team'),
    invite: (body: CreateInvitation): Promise<Invitation> =>
      request(invitationSchema, '/api/v1/panel/team/invitations', { method: 'POST', body }),
    revokeInvitation: (id: string): Promise<{ ok: boolean }> =>
      request(
        z.object({ ok: z.boolean() }),
        `/api/v1/panel/team/invitations/${encodeURIComponent(id)}/revoke`,
        { method: 'POST' },
      ),
    removeStaff: (userId: string): Promise<{ ok: boolean }> =>
      request(
        z.object({ ok: z.boolean() }),
        `/api/v1/panel/team/members/${encodeURIComponent(userId)}/remove`,
        { method: 'POST' },
      ),
  };
}

export type ApiClient = ReturnType<typeof createClient>;
