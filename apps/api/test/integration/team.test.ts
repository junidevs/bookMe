/**
 * Salon staff: the owner invites by e-mail, the first sign-in with that verified address joins.
 * Every test here tries to get around a rule: role, salon, invitation state or request shape.
 */
import type { Server } from 'node:http';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UsersService } from '../../src/auth/users.service.ts';
import type { Sql } from '../../src/database/database.ts';
import { MAX_OPEN_INVITATIONS } from '../../src/panel/team.controller.ts';
import { PUBLIC_URL, freshDatabase, signIn, startApp, startIdp, testEnv } from './helpers.ts';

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
  await sql`delete from business_staff`;
  await sql`delete from staff_invitations`;
});

const get = (cookie: string | null, url: string) =>
  app.inject({ method: 'GET', url, headers: cookie ? { cookie } : {} });

const post = (cookie: string | null, url: string, payload?: object, origin = PUBLIC_URL) =>
  app.inject({
    method: 'POST',
    url,
    headers: { ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}) },
    ...(payload ? { payload } : {}),
  });

const invite = (cookie: string | null, email: string, extra: object = {}) =>
  post(cookie, '/api/v1/panel/team/invitations', { email, ...extra });

async function session(login: string): Promise<string> {
  const { cookie } = await signIn(app, login);
  if (!cookie) throw new Error(`${login} could not sign in`);
  return cookie;
}

async function salonB(): Promise<string> {
  const [b] = await sql<{ id: string }[]>`
    insert into businesses (slug, name, time_zone, owner_email)
    values ('inny', 'Inny Salon', 'Europe/Warsaw', 'olek@example.test')
    on conflict (slug) do update set name = excluded.name
    returning id`;
  return b!.id;
}

describe('team', () => {
  it('lets the owner invite staff, who join on sign-in and see the agenda', async () => {
    const anna = await session('anna');
    const created = await invite(anna, 'Ola@StudioFala.example');
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ email: 'ola@studiofala.example' });

    const ola = await session('ola');
    const me = await get(ola, '/api/auth/me');
    expect(me.json().business).toMatchObject({ slug: 'fala', role: 'staff' });
    const agenda = await get(ola, '/api/v1/panel/bookings?days=7');
    expect(agenda.statusCode).toBe(200);

    const team = (await get(anna, '/api/v1/panel/team')).json();
    expect(team.invitations).toEqual([]);
    expect(team.members.map((m: { email: string; role: string }) => [m.email, m.role])).toEqual([
      ['anna@studiofala.example', 'owner'],
      ['ola@studiofala.example', 'staff'],
    ]);
    const [audit] = await sql<{ count: number }[]>`
      select count(*)::int as count from audit_log where action in ('staff_invited', 'staff_joined')`;
    expect(audit?.count).toBeGreaterThanOrEqual(2);
  });

  it('keeps the team to the owner: staff cannot read it, invite or remove', async () => {
    const anna = await session('anna');
    await invite(anna, 'ola@studiofala.example');
    const ola = await session('ola');
    expect((await get(ola, '/api/v1/panel/team')).statusCode).toBe(403);
    expect((await invite(ola, 'friend@example.com')).statusCode).toBe(403);
    const [owner] = await sql<{ owner_user_id: string }[]>`
      select owner_user_id from businesses where slug = 'fala'`;
    const removal = await post(ola, `/api/v1/panel/team/members/${owner!.owner_user_id}/remove`);
    expect(removal.statusCode).toBe(403);
    const [count] = await sql<{ count: number }[]>`
      select count(*)::int as count from staff_invitations where email = 'friend@example.com'`;
    expect(count?.count).toBe(0);
  });

  it('removes staff, who lose the panel on their very next request', async () => {
    const anna = await session('anna');
    await invite(anna, 'ola@studiofala.example');
    const ola = await session('ola');
    expect((await get(ola, '/api/v1/panel/bookings')).statusCode).toBe(200);

    const [member] = await sql<{ user_id: string }[]>`select user_id from business_staff`;
    const removed = await post(anna, `/api/v1/panel/team/members/${member!.user_id}/remove`);
    expect(removed.statusCode).toBe(200);
    expect((await get(ola, '/api/v1/panel/bookings')).statusCode).toBe(403);
    expect((await get(ola, '/api/auth/me')).json().business).toBeNull();
  });

  it('does not let the owner be removed', async () => {
    const anna = await session('anna');
    const [owner] = await sql<{ owner_user_id: string }[]>`
      select owner_user_id from businesses where slug = 'fala'`;
    const r = await post(anna, `/api/v1/panel/team/members/${owner!.owner_user_id}/remove`);
    expect(r.statusCode).toBe(404);
    expect((await get(anna, '/api/v1/panel/team')).statusCode).toBe(200);
  });

  it('does not let a revoked or expired invitation in', async () => {
    const anna = await session('anna');
    const revoked = (await invite(anna, 'ola@studiofala.example')).json();
    const r1 = await post(anna, `/api/v1/panel/team/invitations/${revoked.id}/revoke`);
    expect(r1.statusCode).toBe(200);
    expect(
      (await post(anna, `/api/v1/panel/team/invitations/${revoked.id}/revoke`)).statusCode,
    ).toBe(404);
    expect((await get(await session('ola'), '/api/v1/panel/bookings')).statusCode).toBe(403);

    await invite(anna, 'ola@studiofala.example');
    await sql`update staff_invitations set expires_at = now() - interval '1 second' where revoked_at is null`;
    expect((await get(await session('ola'), '/api/v1/panel/bookings')).statusCode).toBe(403);
    // A new invitation replaces the expired one.
    expect((await invite(anna, 'ola@studiofala.example')).statusCode).toBe(201);
    expect((await get(await session('ola'), '/api/v1/panel/bookings')).statusCode).toBe(200);
  });

  it('accepts an invitation only for a verified e-mail', async () => {
    const anna = await session('anna');
    await invite(anna, 'mallory@example.com');
    const users = app.get(UsersService);
    await users.signIn(
      { sub: 'mallory', email: 'mallory@example.com', emailVerified: false, name: 'M' },
      'test',
    );
    const [joined] = await sql<
      { count: number }[]
    >`select count(*)::int as count from business_staff`;
    expect(joined?.count).toBe(0);
  });

  it('keeps salons apart: owner B cannot see, revoke or remove anything of salon A', async () => {
    await salonB();
    const anna = await session('anna');
    const invitation = (await invite(anna, 'ola@studiofala.example')).json();
    const olek = await session('olek');
    const teamB = (await get(olek, '/api/v1/panel/team')).json();
    expect(JSON.stringify(teamB)).not.toContain('studiofala');

    expect(
      (await post(olek, `/api/v1/panel/team/invitations/${invitation.id}/revoke`)).statusCode,
    ).toBe(404);
    const ola = await session('ola');
    expect((await get(ola, '/api/auth/me')).json().business.slug).toBe('fala');
    const [member] = await sql<{ user_id: string }[]>`select user_id from business_staff`;
    expect(
      (await post(olek, `/api/v1/panel/team/members/${member!.user_id}/remove`)).statusCode,
    ).toBe(404);
    expect((await get(ola, '/api/v1/panel/bookings')).statusCode).toBe(200);
  });

  it('keeps one salon per account: a second invitation does not move staff', async () => {
    await salonB();
    const anna = await session('anna');
    await invite(anna, 'ola@studiofala.example');
    await session('ola');
    const olek = await session('olek');
    expect((await invite(olek, 'ola@studiofala.example')).statusCode).toBe(201);
    const ola = await session('ola');
    expect((await get(ola, '/api/auth/me')).json().business.slug).toBe('fala');
  });

  it('drops extra fields: the body cannot choose the salon or the role', async () => {
    const b = await salonB();
    const anna = await session('anna');
    const r = await invite(anna, 'ola@studiofala.example', { businessId: b, role: 'owner' });
    expect(r.statusCode).toBe(201);
    const [row] = await sql<{ slug: string }[]>`
      select b.slug from staff_invitations i join businesses b on b.id = i.business_id`;
    expect(row?.slug).toBe('fala');
    const ola = await session('ola');
    expect((await get(ola, '/api/auth/me')).json().business.role).toBe('staff');
  });

  it('refuses bad input, a second invitation for a member, and too many invitations', async () => {
    const anna = await session('anna');
    expect((await invite(anna, 'not-an-email')).statusCode).toBe(400);
    expect((await post(anna, '/api/v1/panel/team/invitations', {})).statusCode).toBe(400);
    const own = await invite(anna, 'anna@studiofala.example');
    expect(own.statusCode).toBe(409);
    expect(own.json()).toEqual({ error: 'already_member' });

    const again1 = (await invite(anna, 'same@example.com')).json();
    const again2 = (await invite(anna, 'same@example.com')).json();
    expect(again2.id).toBe(again1.id);

    for (let i = 1; i < MAX_OPEN_INVITATIONS; i++) {
      expect((await invite(anna, `person${i}@example.com`)).statusCode).toBe(201);
    }
    const over = await invite(anna, 'one-too-many@example.com');
    expect(over.statusCode).toBe(409);
    expect(over.json()).toEqual({ error: 'limit_reached' });
  });

  it('needs a session and our Origin', async () => {
    expect((await get(null, '/api/v1/panel/team')).statusCode).toBe(401);
    const anna = await session('anna');
    expect((await invite(null, 'x@example.com')).statusCode).toBe(401);
    const cross = await post(
      anna,
      '/api/v1/panel/team/invitations',
      { email: 'x@example.com' },
      '',
    );
    expect(cross.statusCode).toBe(403);
  });
});
