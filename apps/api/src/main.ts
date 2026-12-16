import { createApp } from './app.ts';
import { SessionsService } from './auth/sessions.service.ts';
import { PostgresThrottlerStorage } from './common/throttler.ts';
import { SQL, type Sql } from './database/database.ts';
import { loadEnv } from './env.ts';
import { initSentry } from './instrument.ts';

const env = loadEnv();
initSentry(env.SENTRY_DSN, env.NODE_ENV);

const app = await createApp({ env });
await app.listen({ host: env.HOST, port: env.PORT });

// Housekeeping: old rate-limit counters, sessions and sign-in flows.
const sessions = app.get(SessionsService);
const limits = new PostgresThrottlerStorage(app.get<Sql>(SQL));
const timer = setInterval(() => {
  void Promise.all([sessions.sweep(), limits.sweep()]).catch(() => {});
}, 10 * 60_000);
timer.unref();
