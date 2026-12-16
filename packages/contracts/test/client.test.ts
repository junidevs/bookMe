import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, backoff, createClient } from '../src/client.ts';
import { demoBusiness } from '../src/demo.ts';

type Reply = Response | Error;

/** A fetch that answers from a list and records what it was asked. */
function fakeFetch(...replies: Reply[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init = {}) => {
    calls.push({ url: String(input), init });
    const reply = replies.shift();
    if (!reply) throw new Error('no reply left');
    if (reply instanceof Error) throw reply;
    return reply;
  });
  return { fetch, calls };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

const booking = {
  serviceId: demoBusiness.services[0].id,
  startsAt: '2026-12-17T09:00:00.000Z',
  customer: { name: 'Ola', email: 'ola@example.com' },
};

beforeEach(() => {
  // No random waits: every backoff is 0 ms unless the server asks for more.
  vi.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('retries', () => {
  it('retries a GET after a server error and returns the next answer', async () => {
    const { fetch, calls } = fakeFetch(json({ error: 'internal' }, 503), json(demoBusiness));
    const api = createClient({ fetch });
    await expect(api.getBusiness('fala')).resolves.toMatchObject({ slug: 'fala' });
    expect(calls).toHaveLength(2);
  });

  it('gives up on a GET after the retries and reports a network error', async () => {
    const { fetch, calls } = fakeFetch(new TypeError('a'), new TypeError('b'), new TypeError('c'));
    const api = createClient({ fetch, retries: 2 });
    await expect(api.getBusiness('fala')).rejects.toMatchObject({ code: 'network', status: 0 });
    expect(calls).toHaveLength(3);
  });

  it('never repeats a POST: a booking could be made twice', async () => {
    const failing = fakeFetch(json({ error: 'internal' }, 503));
    await expect(
      createClient({ fetch: failing.fetch }).createBooking('fala', booking),
    ).rejects.toMatchObject({ code: 'internal', status: 503 });
    expect(failing.calls).toHaveLength(1);

    const offline = fakeFetch(new TypeError('offline'));
    await expect(
      createClient({ fetch: offline.fetch }).createBooking('fala', booking),
    ).rejects.toMatchObject({ code: 'network' });
    expect(offline.calls).toHaveLength(1);
  });

  it('waits as long as Retry-After says, but at most 10 s', async () => {
    vi.useFakeTimers();
    const { fetch, calls } = fakeFetch(
      json({ error: 'rate_limited' }, 429, { 'retry-after': '60' }),
      json(demoBusiness),
    );
    const result = createClient({ fetch }).getBusiness('fala');
    await vi.advanceTimersByTimeAsync(9_999);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toMatchObject({ slug: 'fala' });
    expect(calls).toHaveLength(2);
  });

  it('backs off with full jitter under a growing cap', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999_999);
    expect([0, 1, 2, 3, 4, 5].map((attempt) => Math.round(backoff(attempt)))).toEqual([
      250, 500, 1000, 2000, 4000, 4000,
    ]);
  });
});

describe('errors', () => {
  it('passes the error code of the contract on', async () => {
    const { fetch } = fakeFetch(json({ error: 'slot_taken' }, 409));
    const error = await createClient({ fetch })
      .createBooking('fala', booking)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'slot_taken', status: 409 });
  });

  it('turns an unknown or unreadable error body into "internal"', async () => {
    const { fetch } = fakeFetch(
      json({ error: 'something_new' }, 400),
      new Response('<html>bad gateway</html>', { status: 400 }),
    );
    const api = createClient({ fetch });
    await expect(api.logout()).rejects.toMatchObject({ code: 'internal', status: 400 });
    await expect(api.logout()).rejects.toMatchObject({ code: 'internal', status: 400 });
  });

  it('refuses an answer that does not match the schema', async () => {
    const { fetch } = fakeFetch(json({ slug: 'fala', name: 42 }));
    await expect(createClient({ fetch, retries: 0 }).getBusiness('fala')).rejects.toMatchObject({
      code: 'invalid_response',
      status: 200,
    });
  });
});

describe('requests', () => {
  it('escapes names and IDs, so a value cannot reach another endpoint', async () => {
    const { fetch, calls } = fakeFetch(json({ error: 'not_found' }, 404), json({ ok: true }));
    const api = createClient({ fetch, baseUrl: 'https://api.example/' });
    await api.getBusiness('../panel/bookings').catch(() => undefined);
    await api.revokeInvitation('x/../../bookings/1/cancel');
    expect(calls.map((c) => c.url)).toEqual([
      'https://api.example/api/v1/businesses/..%2Fpanel%2Fbookings',
      'https://api.example/api/v1/panel/team/invitations/x%2F..%2F..%2Fbookings%2F1%2Fcancel/revoke',
    ]);
  });

  it('sends no cookies unless asked, a JSON body, the idempotency key and a timeout', async () => {
    const { fetch, calls } = fakeFetch(
      json({ ...booking, id: '00000000-0000-4000-8000-000000000009' }),
    );
    await createClient({ fetch, headers: { 'x-forwarded-for': '198.51.100.7' } })
      .createBooking('fala', booking, 'key-12345678')
      .catch(() => undefined);
    const [call] = calls;
    expect(call?.init.credentials).toBe('omit');
    expect(call?.init.method).toBe('POST');
    expect(JSON.parse(String(call?.init.body))).toEqual(booking);
    expect(call?.init.headers).toMatchObject({
      'content-type': 'application/json',
      'idempotency-key': 'key-12345678',
      'x-forwarded-for': '198.51.100.7',
    });
    expect(call?.init.signal).toBeInstanceOf(AbortSignal);
  });

  it('the panel sends its cookie and only the filters it was given', async () => {
    const { fetch, calls } = fakeFetch(json({ error: 'unauthorized' }, 401));
    await createClient({ fetch, credentials: 'same-origin' })
      .panelBookings({ from: '2026-12-16', days: 7, limit: undefined })
      .catch(() => undefined);
    expect(calls[0]?.url).toBe('/api/v1/panel/bookings?from=2026-12-16&days=7');
    expect(calls[0]?.init.credentials).toBe('same-origin');
  });
});
