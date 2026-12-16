import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createIdp } from '@bookme/dev-idp/idp';
import { createApp } from '../../src/app.ts';
import { createSql, type Sql } from '../../src/database/database.ts';
import { migrate } from '../../src/database/migrate.ts';
import { seed } from '../../src/database/seed.ts';
import { loadEnv, type Env } from '../../src/env.ts';

export const databaseUrl = process.env['TEST_DATABASE_URL'];
if (!databaseUrl) {
  throw new Error(
    'Set TEST_DATABASE_URL, e.g. postgres://booking:booking@localhost:5432/booking_test',
  );
}

export const PUBLIC_URL = 'http://localhost:8080';
export const CLIENT_SECRET = 'test-client-secret-of-32-chars!!';
export const ownerEmail = 'anna@studiofala.example';

export function testEnv(
  overrides: Record<string, string> = {},
  issuer = 'http://localhost:1/idp',
): Env {
  return loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: databaseUrl,
    PUBLIC_URL,
    OIDC_ISSUER: issuer,
    OIDC_CLIENT_ID: 'bookme-panel',
    OIDC_CLIENT_SECRET: CLIENT_SECRET,
    LOG_LEVEL: 'silent',
    ...overrides,
  });
}

export async function freshDatabase(): Promise<Sql> {
  const sql = createSql(testEnv());
  await sql.unsafe('drop schema if exists public cascade; create schema public;');
  await migrate(sql);
  await seed(sql, { ownerEmail });
  return sql;
}

export async function startApp(env: Env): Promise<NestFastifyApplication> {
  return createApp({ env });
}

export async function startIdp(): Promise<{ issuer: string; server: Server }> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const issuer = `http://localhost:${port}/idp`;
  server.on(
    'request',
    createIdp({
      issuer,
      clientId: 'bookme-panel',
      clientSecret: CLIENT_SECRET,
      redirectUris: [`${PUBLIC_URL}/api/auth/callback`],
    }),
  );
  return { issuer, server };
}

/** Reads `name=value` pairs from Set-Cookie headers. */
export function cookiesFrom(setCookie: string | string[] | undefined): Map<string, string> {
  const jar = new Map<string, string>();
  for (const line of [setCookie ?? []].flat()) {
    const [pair = ''] = line.split(';');
    const index = pair.indexOf('=');
    jar.set(pair.slice(0, index), pair.slice(index + 1));
  }
  return jar;
}

const cookieHeader = (jar: Map<string, string>): string =>
  [...jar]
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');

/**
 * Signs in through the real OpenID Connect flow: API -> dev-idp login form -> API callback.
 * Returns the session cookie, or the final redirect when sign-in fails.
 */
export async function signIn(
  app: NestFastifyApplication,
  login: string,
): Promise<{ cookie: string | null; location: string }> {
  const start = await app.inject({ method: 'GET', url: '/api/auth/login' });
  const apiJar = cookiesFrom(start.headers['set-cookie']);
  const idpJar = new Map<string, string>();
  let next = String(start.headers['location']);
  let method: 'GET' | 'POST' = 'GET';
  let body: string | undefined;

  for (let hop = 0; hop < 15 && !next.startsWith(PUBLIC_URL); hop++) {
    const response = await fetch(next, {
      method,
      redirect: 'manual',
      ...(method === 'POST' ? { body } : {}),
      headers: {
        cookie: cookieHeader(idpJar),
        ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
      },
    });
    for (const [k, v] of cookiesFrom(response.headers.getSetCookie())) idpJar.set(k, v);
    const location = response.headers.get('location');
    if (location) {
      next = new URL(location, next).href;
      method = 'GET';
      body = undefined;
      continue;
    }
    const html = await response.text();
    const action = /action="([^"]+)"/.exec(html)?.[1];
    if (!action) throw new Error(`sign-in stuck at ${next}: ${response.status}`);
    next = new URL(action.replace(/&#47;/g, '/'), next).href;
    method = 'POST';
    body = new URLSearchParams({ login, password: 'whatever' }).toString();
    if (login === '' || hop > 10) break;
  }

  const callback = new URL(next);
  if (!callback.href.startsWith(PUBLIC_URL)) return { cookie: null, location: next };
  const done = await app.inject({
    method: 'GET',
    url: `${callback.pathname}${callback.search}`,
    headers: { cookie: cookieHeader(apiJar) },
  });
  const session = cookiesFrom(done.headers['set-cookie']).get('bookme_session');
  return {
    cookie: session ? `bookme_session=${session}` : null,
    location: String(done.headers['location']),
  };
}

export const tomorrowSlot = async (
  app: NestFastifyApplication,
  serviceId: string,
  offsetDays = 1,
  index = 0,
): Promise<string> => {
  for (let d = offsetDays; d < offsetDays + 10; d++) {
    const date = new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/businesses/fala/slots?serviceId=${serviceId}&date=${date}`,
    });
    const free = (response.json() as { slots: { startsAt: string; free: boolean }[] }).slots.filter(
      (s) => s.free,
    );
    const slot = free[index];
    if (slot) return slot.startsAt;
  }
  throw new Error('no free slot');
};
