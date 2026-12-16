// Nest reads its decorator metadata through the Reflect API.
// oxlint-disable-next-line import/no-unassigned-import
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.ts';
import { SessionsService } from './auth/sessions.service.ts';
import { ApiException } from './common/errors.ts';
import { header, type BookmeRequest } from './common/http.ts';
import type { Sql } from './database/database.ts';
import type { Env } from './env.ts';

const requestIdPattern = /^[A-Za-z0-9-]{8,64}$/;
const publicPrefix = '/api/v1/businesses/';
const sessionPrefixes = ['/api/auth/', '/api/v1/panel/'];

export interface CreateAppOptions {
  env: Env;
  sql?: Sql;
}

export async function createApp({ env, sql }: CreateAppOptions): Promise<NestFastifyApplication> {
  const secure = new URL(env.PUBLIC_URL).protocol === 'https:';
  const publicOrigin = new URL(env.PUBLIC_URL).origin;
  const adapter = new FastifyAdapter({
    // Only the ingress may say who the client is. A list of addresses, never a hop count.
    trustProxy: env.TRUST_PROXY.length > 0 ? env.TRUST_PROXY : false,
    bodyLimit: 16 * 1024,
    connectionTimeout: 30_000,
    requestTimeout: 15_000,
    requestIdHeader: false,
    genReqId: (req: { headers: Record<string, string | string[] | undefined> }) => {
      const given = req.headers['x-request-id'];
      return typeof given === 'string' && requestIdPattern.test(given) ? given : randomUUID();
    },
    logger:
      env.LOG_LEVEL === 'silent'
        ? false
        : {
            level: env.LOG_LEVEL,
            // Paths only: queries may hold sign-in codes, headers may hold cookies.
            serializers: {
              req: (req: { method: string; url: string; id: string }) => ({
                id: req.id,
                method: req.method,
                path: req.url.split('?')[0],
              }),
            },
          },
  });

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.forRoot(env, sql),
    adapter,
    {
      logger: env.LOG_LEVEL === 'silent' ? false : ['error', 'warn', 'log'],
      bufferLogs: false,
    },
  );
  app.enableShutdownHooks();
  const sessions = app.get(SessionsService);
  const fastify = app.getHttpAdapter().getInstance();

  fastify.addHook('onRequest', async (request, reply) => {
    const path = request.url.split('?')[0] ?? '';
    void reply.header('x-request-id', request.id);
    (request as BookmeRequest).strictLimit = env.RATE_LIMIT_STRICT_PER_MINUTE;

    if (path.startsWith(publicPrefix)) {
      // Widgets call these from any site. No cookies are read here, so no credentials either.
      void reply.header('access-control-allow-origin', '*');
      if (request.method === 'OPTIONS') {
        return reply
          .header('access-control-allow-methods', 'GET, POST')
          .header('access-control-allow-headers', 'content-type, idempotency-key, x-request-id')
          .header('access-control-max-age', '600')
          .status(204)
          .send();
      }
      return;
    }

    if (sessionPrefixes.some((prefix) => path.startsWith(prefix))) {
      void reply.header('cache-control', 'no-store');
      // Cookies are SameSite=Lax; a matching Origin is a second lock against CSRF.
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        const origin = header(request, 'origin');
        if (origin !== publicOrigin) {
          return reply.status(403).send({ error: 'forbidden' });
        }
      }
      const token = sessions.tokenFrom(header(request, 'cookie'));
      if (token) {
        const auth = await sessions.resolve(token);
        if (auth) (request as unknown as BookmeRequest).auth = auth;
      }
    }
  });

  fastify.addHook('onSend', async (_request, reply, payload) => {
    void reply
      .header('content-security-policy', "default-src 'none'; frame-ancestors 'none'")
      .header('x-content-type-options', 'nosniff')
      .header('referrer-policy', 'no-referrer')
      .header('cross-origin-resource-policy', 'cross-origin');
    if (secure) {
      void reply.header('strict-transport-security', 'max-age=63072000; includeSubDomains');
    }
    return payload;
  });

  await app.init();
  return app;
}

export { ApiException };
