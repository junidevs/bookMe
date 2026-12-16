import type { Server } from 'node:http';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { demoBusiness } from '@bookme/contracts';
import type { Sql } from '../../src/database/database.ts';
import {
  PUBLIC_URL,
  freshDatabase,
  signIn,
  startApp,
  startIdp,
  testEnv,
  tomorrowSlot,
} from './helpers.ts';

const [haircut] = demoBusiness.services;

let sql: Sql;
let app: NestFastifyApplication;
let idp: { issuer: string; server: Server };

beforeAll(async () => {
  sql = await freshDatabase();
  idp = await startIdp();
  app = await startApp(testEnv({}, idp.issuer));
});

afterAll(async () => {
  await app?.close();
  idp?.server.close();
  await sql?.end();
});

beforeEach(async () => {
  await sql`delete from rate_limits`;
});

const panel = (cookie: string | null, url = '/api/v1/panel/bookings?days=7') =>
  app.inject({ method: 'GET', url, headers: cookie ? { cookie } : {} });

const cancel = (cookie: string, id: string, origin: string | null = PUBLIC_URL) =>
  app.inject({
    method: 'POST',
    url: `/api/v1/panel/bookings/${id}/cancel`,
    headers: { cookie, ...(origin ? { origin } : {}) },
  });

describe('sign-in', () => {
  it('builds the sign-in redirect from PUBLIC_URL, never from Host or X-Forwarded-Host', async () => {
    const r = await app.inject({
      method: 'GET',
      url: '/api/auth/login',
      headers: { host: 'evil.example', 'x-forwarded-host': 'evil.example' },
    });
    expect(r.statusCode).toBe(302);
    const location = new URL(String(r.headers['location']));
    expect(location.searchParams.get('redirect_uri')).toBe(`${PUBLIC_URL}/api/auth/callback`);
    expect(String(r.headers['location'])).not.toContain('evil.example');
  });

  it('signs in anna through OpenID Connect and binds the salon to her account', async () => {
    const { cookie, location } = await signIn(app, 'anna');
    expect(location).toBe('/panel/');
    expect(cookie).toMatch(/^bookme_session=[A-Za-z0-9_-]{43}$/);
    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: cookie! },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({
      user: { email: 'anna@studiofala.example' },
      business: { slug: 'fala', name: 'Studio Fala' },
    });
    const [audit] = await sql<{ count: number }[]>`
      select count(*)::int as count from audit_log where action = 'login'`;
    expect(audit?.count).toBeGreaterThan(0);
  });

  it('sets an HttpOnly, SameSite=Lax session cookie and stores only its hash', async () => {
    const start = await app.inject({ method: 'GET', url: '/api/auth/login' });
    expect(start.statusCode).toBe(302);
    const location = new URL(String(start.headers['location']));
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    expect(location.searchParams.get('state')).toBeTruthy();
    expect(location.searchParams.get('nonce')).toBeTruthy();
    expect(String(start.headers['set-cookie'])).toMatch(/HttpOnly; SameSite=Lax/);

    const { cookie } = await signIn(app, 'anna');
    const token = cookie!.split('=')[1]!;
    const rows = await sql<{ token_hash: Buffer }[]>`select token_hash from sessions`;
    expect(rows.some((r) => r.token_hash.toString('base64url') === token)).toBe(false);
    expect(rows.every((r) => r.token_hash.length === 32)).toBe(true);
  });

  it('gives a new session on every sign-in', async () => {
    const first = await signIn(app, 'anna');
    const second = await signIn(app, 'anna');
    expect(first.cookie).not.toBe(second.cookie);
  });

  it('sends a failed sign-in back to the panel with login=failed', async () => {
    const result = await signIn(app, 'nobody');
    expect(result.cookie).toBeNull();
    const forged = await app.inject({ method: 'GET', url: '/api/auth/callback?code=x&state=y' });
    expect(forged.statusCode).toBe(302);
    expect(forged.headers['location']).toBe('/panel/?login=failed');
  });

  it('does not redirect anywhere but the panel after sign-in', async () => {
    const start = await app.inject({
      method: 'GET',
      url: `/api/auth/login?returnTo=${encodeURIComponent('https://evil.example/')}`,
    });
    const [row] = await sql<{ return_to: string }[]>`
      select return_to from auth_flows order by expires_at desc limit 1`;
    expect(start.statusCode).toBe(302);
    expect(row?.return_to).toBe('/panel/');
  });

  it('logs out by revoking the session in the database', async () => {
    const { cookie } = await signIn(app, 'anna');
    const out = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie: cookie!, origin: PUBLIC_URL },
    });
    expect(out.statusCode).toBe(200);
    expect(String(out.headers['set-cookie'])).toContain('Max-Age=0');
    expect((await panel(cookie)).statusCode).toBe(401);
  });
});

describe('panel', () => {
  it('requires a session', async () => {
    const response = await panel(null);
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ error: 'unauthorized' });
  });

  it('lists the salon agenda with customers, and cancels a visit', async () => {
    const { cookie } = await signIn(app, 'anna');
    const startsAt = await tomorrowSlot(app, haircut!.id);
    const booked = await app.inject({
      method: 'POST',
      url: '/api/v1/businesses/fala/bookings',
      payload: {
        serviceId: haircut?.id,
        startsAt,
        customer: { name: 'Ola', email: 'ola@example.com' },
      },
    });
    const id = booked.json().id as string;

    const list = await panel(cookie);
    expect(list.statusCode).toBe(200);
    const agenda = list.json();
    expect(agenda.timeZone).toBe('Europe/Warsaw');
    const visit = agenda.bookings.find((b: { id: string }) => b.id === id);
    expect(visit).toMatchObject({ status: 'confirmed', customer: { name: 'Ola' } });

    const cancelled = await cancel(cookie!, id);
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json().status).toBe('cancelled');
    // The slot is free again.
    const again = await app.inject({
      method: 'POST',
      url: '/api/v1/businesses/fala/bookings',
      payload: {
        serviceId: haircut?.id,
        startsAt,
        customer: { name: 'Ula', email: 'ula@example.com' },
      },
    });
    expect(again.statusCode).toBe(201);
  });

  it('refuses a state change without our Origin (CSRF)', async () => {
    const { cookie } = await signIn(app, 'anna');
    const [demo] = await sql<{ id: string }[]>`select id from bookings where demo limit 1`;
    expect((await cancel(cookie!, demo!.id, null)).statusCode).toBe(403);
    expect((await cancel(cookie!, demo!.id, 'https://evil.example')).statusCode).toBe(403);
  });

  it('keeps salons apart: owner A cannot read or cancel bookings of salon B', async () => {
    // Salon B belongs to olek; anna owns Studio Fala.
    const [b] = await sql<{ id: string }[]>`
      insert into businesses (slug, name, time_zone, owner_email)
      values ('inny', 'Inny Salon', 'Europe/Warsaw', 'olek@example.test') returning id`;
    await sql`
      insert into services (id, business_id, position, name_pl, name_en, icon, duration_minutes, price_minor, currency)
      values ('11111111-1111-4111-8111-111111111111', ${b!.id}, 0, 'Strzyżenie', 'Haircut', 'haircut', 30, 5000, 'PLN')`;
    const [other] = await sql<{ id: string }[]>`
      insert into bookings (business_id, service_id, starts_at, ends_at, customer_name, customer_email)
      values (${b!.id}, '11111111-1111-4111-8111-111111111111', now() + interval '1 day',
              now() + interval '1 day 30 minutes', 'Tajny Klient', 'tajny@example.com') returning id`;

    const anna = await signIn(app, 'anna');
    const list = await panel(anna.cookie);
    expect(JSON.stringify(list.json())).not.toContain('Tajny Klient');
    const attempt = await cancel(anna.cookie!, other!.id);
    expect(attempt.statusCode).toBe(404);
    const [row] = await sql<
      { status: string }[]
    >`select status from bookings where id = ${other!.id}`;
    expect(row?.status).toBe('confirmed');

    const olek = await signIn(app, 'olek');
    const olekList = await panel(olek.cookie);
    expect(olekList.json().bookings.map((x: { id: string }) => x.id)).toEqual([other!.id]);
  });

  it('forbids the panel to an account without a salon', async () => {
    await sql`update businesses set owner_user_id = null where slug = 'inny'`;
    await sql`update businesses set owner_email = null where slug = 'inny'`;
    const olek = await signIn(app, 'olek');
    expect((await panel(olek.cookie)).statusCode).toBe(403);
  });

  it('rejects expired and revoked sessions', async () => {
    const expired = await signIn(app, 'anna');
    await sql`update sessions set expires_at = now() - interval '1 second' where revoked_at is null`;
    expect((await panel(expired.cookie)).statusCode).toBe(401);

    const revoked = await signIn(app, 'anna');
    await sql`update sessions set revoked_at = now()`;
    expect((await panel(revoked.cookie)).statusCode).toBe(401);
  });

  it('ignores a made-up session cookie', async () => {
    const response = await panel(`bookme_session=${'A'.repeat(43)}`);
    expect(response.statusCode).toBe(401);
  });
});

describe('rate limits', () => {
  const bookingBody = {
    serviceId: haircut?.id,
    startsAt: '2020-01-01T08:00:00.000Z',
    customer: { name: 'A', email: 'a@example.com' },
  };

  it('answers 429 with Retry-After after ten bookings a minute', async () => {
    const codes: number[] = [];
    let last;
    for (let i = 0; i < 11; i++) {
      last = await app.inject({
        method: 'POST',
        url: '/api/v1/businesses/fala/bookings',
        payload: bookingBody,
      });
      codes.push(last.statusCode);
    }
    expect(codes.slice(0, 10).every((c) => c === 422)).toBe(true);
    expect(last?.statusCode).toBe(429);
    expect(last?.json()).toEqual({ error: 'rate_limited' });
    expect(Number(last?.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('counts together across two API instances', async () => {
    const second = await startApp(testEnv({}, idp.issuer));
    try {
      const codes: number[] = [];
      for (let i = 0; i < 12; i++) {
        const target = i % 2 === 0 ? app : second;
        const r = await target.inject({
          method: 'POST',
          url: '/api/v1/businesses/fala/bookings',
          payload: bookingBody,
        });
        codes.push(r.statusCode);
      }
      expect(codes.filter((c) => c === 429).length).toBeGreaterThanOrEqual(2);
    } finally {
      await second.close();
    }
  });

  it('ignores X-Forwarded-For from a client that is not the ingress', async () => {
    let last;
    for (let i = 0; i < 11; i++) {
      last = await app.inject({
        method: 'POST',
        url: '/api/v1/businesses/fala/bookings',
        payload: bookingBody,
        headers: { 'x-forwarded-for': `203.0.113.${i}` },
      });
    }
    expect(last?.statusCode).toBe(429);
  });

  it('trusts X-Forwarded-For only from the configured ingress', async () => {
    const behindIngress = await startApp(testEnv({ TRUST_PROXY: '10.0.0.10' }, idp.issuer));
    try {
      const send = (client: string, remoteAddress: string) =>
        behindIngress.inject({
          method: 'POST',
          url: '/api/v1/businesses/fala/bookings',
          payload: bookingBody,
          remoteAddress,
          headers: { 'x-forwarded-for': client },
        });
      for (let i = 0; i < 10; i++) await send('198.51.100.1', '10.0.0.10');
      expect((await send('198.51.100.1', '10.0.0.10')).statusCode).toBe(429);
      // Another real client behind the same ingress has its own counter.
      expect((await send('198.51.100.2', '10.0.0.10')).statusCode).toBe(422);
    } finally {
      await behindIngress.close();
    }
  });

  it('counts a whole IPv6 /64 as one client', async () => {
    const behindIngress = await startApp(testEnv({ TRUST_PROXY: '10.0.0.10' }, idp.issuer));
    try {
      const codes: number[] = [];
      for (let i = 0; i < 11; i++) {
        const r = await behindIngress.inject({
          method: 'POST',
          url: '/api/v1/businesses/fala/bookings',
          payload: bookingBody,
          remoteAddress: '10.0.0.10',
          // A fresh address of the same network for every attempt.
          headers: { 'x-forwarded-for': `2001:db8:1:2::${(i + 1).toString(16)}` },
        });
        codes.push(r.statusCode);
      }
      expect(codes.at(-1)).toBe(429);
    } finally {
      await behindIngress.close();
    }
  });

  it('limits sign-in attempts more strictly', async () => {
    let last;
    for (let i = 0; i < 11; i++) last = await app.inject({ method: 'GET', url: '/api/auth/login' });
    expect(last?.statusCode).toBe(429);
    expect(last?.headers['retry-after']).toBeDefined();
  });

  it('takes the strict limit from RATE_LIMIT_STRICT_PER_MINUTE', async () => {
    await sql`delete from rate_limits`;
    const strict = await startApp(testEnv({ RATE_LIMIT_STRICT_PER_MINUTE: '3' }, idp.issuer));
    try {
      const codes: number[] = [];
      for (let i = 0; i < 4; i++) {
        const r = await strict.inject({
          method: 'POST',
          url: '/api/v1/businesses/fala/bookings',
          payload: bookingBody,
        });
        codes.push(r.statusCode);
      }
      expect(codes).toEqual([422, 422, 422, 429]);
    } finally {
      await strict.close();
    }
  });
});
