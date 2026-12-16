import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { demoBusiness } from '@bookme/contracts';
import type { Sql } from '../../src/database/database.ts';
import { seed } from '../../src/database/seed.ts';
import { freshDatabase, ownerEmail, startApp, testEnv, tomorrowSlot } from './helpers.ts';

const [haircut, colouring, blowDry] = demoBusiness.services;
const base = '/api/v1/businesses/fala';
const customer = { name: 'Ola', email: 'ola@example.com' };

let sql: Sql;
let app: NestFastifyApplication;

beforeAll(async () => {
  sql = await freshDatabase();
  app = await startApp(testEnv());
});

afterAll(async () => {
  await app?.close();
  await sql?.end();
});

beforeEach(async () => {
  await sql`delete from rate_limits`;
});

const book = (body: unknown, headers: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url: `${base}/bookings`, payload: body as object, headers });

describe('public API', () => {
  it('describes the salon without owner data', async () => {
    const response = await app.inject({ method: 'GET', url: base });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.name).toBe('Studio Fala');
    expect(body.timeZone).toBe('Europe/Warsaw');
    expect(body.services).toHaveLength(3);
    expect(JSON.stringify(body)).not.toContain(ownerEmail);
    expect(body).not.toHaveProperty('id');
  });

  it('answers 404 with a contract error for an unknown salon', async () => {
    const response = await app.inject({ method: 'GET', url: `${base}x` });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'not_found' });
  });

  it('lists the slots of a day and marks the taken ones', async () => {
    const date = new Date(Date.now() + 86_400_000 * 2).toISOString().slice(0, 10);
    const response = await app.inject({
      method: 'GET',
      url: `${base}/slots?serviceId=${haircut?.id}&date=${date}`,
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.date).toBe(date);
    for (const slot of body.slots) {
      expect(new Date(slot.startsAt).getTime()).toBeGreaterThan(Date.now());
      expect(typeof slot.free).toBe('boolean');
    }
  });

  it('gives the three nearest free slots of every service', async () => {
    const response = await app.inject({ method: 'GET', url: `${base}/slots/next?limit=3` });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.services).toHaveLength(3);
    for (const service of body.services) expect(service.slots).toHaveLength(3);
  });

  it('returns reviews with their average', async () => {
    const response = await app.inject({ method: 'GET', url: `${base}/reviews` });
    const body = response.json();
    expect(body.count).toBe(4);
    expect(body.average).toBe(4.5);
    expect(body.reviews.map((r: { author: string }) => r.author)).toContain('Ola');
  });

  it('opens public endpoints to any site without credentials', async () => {
    const preflight = await app.inject({
      method: 'OPTIONS',
      url: `${base}/bookings`,
      headers: { origin: 'https://other.example', 'access-control-request-method': 'POST' },
    });
    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('*');
    expect(preflight.headers['access-control-allow-credentials']).toBeUndefined();
    const panel = await app.inject({
      method: 'GET',
      url: '/api/v1/panel/bookings',
      headers: { origin: 'https://other.example' },
    });
    expect(panel.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('sends security headers', async () => {
    const response = await app.inject({ method: 'GET', url: base });
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['x-request-id']).toBeTruthy();
  });
});

describe('validation', () => {
  it('rejects an empty body with 400', async () => {
    const response = await book({});
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toBe('validation_failed');
  });

  it('rejects bad query parameters and SQL in identifiers', async () => {
    for (const url of [
      `${base}/slots?serviceId=${encodeURIComponent("1' or '1'='1")}&date=2026-12-17`,
      `${base}/slots?serviceId=${haircut?.id}&date=tomorrow`,
      `/api/v1/businesses/${encodeURIComponent("fala' --")}`,
      `${base}/slots/next?limit=1000`,
    ]) {
      const response = await app.inject({ method: 'GET', url });
      expect({ url, status: response.statusCode }).toEqual({ url, status: 400 });
      expect(response.json().error).toBe('validation_failed');
    }
  });

  it('rejects a bad e-mail, an empty name and a bad idempotency key', async () => {
    const startsAt = await tomorrowSlot(app, haircut!.id);
    expect(
      (await book({ serviceId: haircut?.id, startsAt, customer: { ...customer, email: 'x' } }))
        .statusCode,
    ).toBe(400);
    expect(
      (await book({ serviceId: haircut?.id, startsAt, customer: { ...customer, name: '  ' } }))
        .statusCode,
    ).toBe(400);
    const badKey = await book(
      { serviceId: haircut?.id, startsAt, customer },
      { 'idempotency-key': 'a b' },
    );
    expect(badKey.statusCode).toBe(400);
  });

  it('refuses bodies over 16 KB', async () => {
    const response = await book({ serviceId: haircut?.id, padding: 'x'.repeat(20_000) });
    expect(response.statusCode).toBe(413);
    expect(response.json().error).toBe('payload_too_large');
  });

  it('refuses a time that is not a slot, or in the past', async () => {
    const startsAt = await tomorrowSlot(app, haircut!.id);
    const shifted = new Date(new Date(startsAt).getTime() + 10 * 60_000).toISOString();
    expect((await book({ serviceId: haircut?.id, startsAt: shifted, customer })).json()).toEqual({
      error: 'slot_unavailable',
    });
    const past = await book({
      serviceId: haircut?.id,
      startsAt: '2020-01-02T08:00:00.000Z',
      customer,
    });
    expect(past.statusCode).toBe(422);
  });
});

describe('bookings', () => {
  it('books a slot and refuses the same slot again with slot_taken', async () => {
    const startsAt = await tomorrowSlot(app, haircut!.id);
    const first = await book({ serviceId: haircut?.id, startsAt, customer });
    expect(first.statusCode).toBe(201);
    const booking = first.json();
    expect(booking).toMatchObject({ serviceId: haircut?.id, startsAt, status: 'confirmed' });
    expect(JSON.stringify(booking)).not.toContain(customer.email);

    const second = await book({ serviceId: haircut?.id, startsAt, customer });
    expect(second.statusCode).toBe(409);
    expect(second.json()).toEqual({ error: 'slot_taken' });
  });

  it('lets only one of two simultaneous bookings of the same time through', async () => {
    const startsAt = await tomorrowSlot(app, colouring!.id, 2);
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        book({
          serviceId: colouring?.id,
          startsAt,
          customer: { name: `K${i}`, email: `k${i}@example.com` },
        }),
      ),
    );
    const codes = results.map((r) => r.statusCode).toSorted();
    expect(codes.filter((c) => c === 201)).toHaveLength(1);
    expect(codes.filter((c) => c === 409)).toHaveLength(5);
  });

  it('blocks overlapping services too, because the database checks time ranges', async () => {
    const startsAt = await tomorrowSlot(app, colouring!.id, 3);
    expect((await book({ serviceId: colouring?.id, startsAt, customer })).statusCode).toBe(201);
    // A blow-dry that starts inside the two-hour colouring.
    const inside = new Date(new Date(startsAt).getTime() + 30 * 60_000).toISOString();
    const overlap = await book({ serviceId: blowDry?.id, startsAt: inside, customer });
    expect(overlap.statusCode).toBe(409);
  });

  it('creates one booking for one idempotency key, even when sent twice at once', async () => {
    const startsAt = await tomorrowSlot(app, haircut!.id, 4);
    const body = { serviceId: haircut?.id, startsAt, customer };
    const headers = { 'idempotency-key': 'key-same-request-001' };
    const [a, b] = await Promise.all([book(body, headers), book(body, headers)]);
    expect(a.statusCode).toBe(201);
    expect(b.statusCode).toBe(201);
    expect(a.json().id).toBe(b.json().id);
    const again = await book(body, headers);
    expect(again.json().id).toBe(a.json().id);
    const [counted] = await sql<{ count: number }[]>`
      select count(*)::int as count from bookings where idempotency_key = 'key-same-request-001'`;
    expect(counted?.count).toBe(1);

    const different = await book({ ...body, customer: { ...customer, name: 'Inna' } }, headers);
    expect(different.statusCode).toBe(422);
    expect(different.json()).toEqual({ error: 'idempotency_conflict' });
  });

  it('never stores fields the client should not set', async () => {
    const startsAt = await tomorrowSlot(app, haircut!.id, 5);
    const forced = '00000000-0000-4000-8000-000000000000';
    const response = await book({
      serviceId: haircut?.id,
      startsAt,
      customer: { ...customer, role: 'owner' },
      id: forced,
      status: 'cancelled',
      demo: true,
      business_id: forced,
    });
    expect(response.statusCode).toBe(201);
    const [row] = await sql<{ id: string; status: string; demo: boolean }[]>`
      select id, status, demo from bookings where id = ${response.json().id}`;
    expect(row).toMatchObject({ status: 'confirmed', demo: false });
    expect(row?.id).not.toBe(forced);
  });

  it('stores script tags as plain text and answers only JSON', async () => {
    const startsAt = await tomorrowSlot(app, haircut!.id, 6);
    const xss = '<script>alert(1)</script>';
    const response = await book({
      serviceId: haircut?.id,
      startsAt,
      customer: { ...customer, name: xss },
    });
    expect(response.statusCode).toBe(201);
    expect(response.headers['content-type']).toContain('application/json');
    const [row] = await sql<{ customer_name: string }[]>`
      select customer_name from bookings where id = ${response.json().id}`;
    expect(row?.customer_name).toBe(xss);
  });
});

describe('seed', () => {
  it('refreshes demo bookings and keeps real ones', async () => {
    const [before] = await sql<{ count: number }[]>`
      select count(*)::int as count from bookings where not demo`;
    await seed(sql, { ownerEmail });
    await seed(sql, { ownerEmail });
    const [after] = await sql<{ count: number }[]>`
      select count(*)::int as count from bookings where not demo`;
    expect(after?.count).toBe(before?.count);
    const [demo] = await sql<
      { count: number }[]
    >`select count(*)::int as count from bookings where demo`;
    expect(demo?.count).toBeGreaterThan(0);
  });
});

describe('health', () => {
  it('reports liveness and readiness', async () => {
    expect((await app.inject({ method: 'GET', url: '/healthz' })).json()).toEqual({ status: 'ok' });
    expect((await app.inject({ method: 'GET', url: '/readyz' })).statusCode).toBe(200);
  });
});
