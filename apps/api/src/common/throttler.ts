import { Inject, Injectable, type ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerStorage } from '@nestjs/throttler';
import { SQL, type Sql } from '../database/database.ts';
import { clientKey } from './client-key.ts';
import type { BookmeRequest } from './http.ts';
type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>;

/**
 * Rate limit counters in Postgres, so every API instance counts together. One statement per hit:
 * `insert … on conflict do update`, which Postgres runs atomically per key.
 */
@Injectable()
export class PostgresThrottlerStorage implements ThrottlerStorage {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
  ): Promise<ThrottlerStorageRecord> {
    const block = blockDuration > 0 ? blockDuration : ttl;
    const [row] = await this.sql<{ hits: number; expires_in: number; blocked_in: number | null }[]>`
      insert into rate_limits as r (key, hits, expires_at)
      values (${key}, 1, now() + ${ttl} * interval '1 millisecond')
      on conflict (key) do update set
        hits = case
          when r.blocked_until > now() then r.hits
          when r.expires_at <= now() then 1
          else r.hits + 1 end,
        expires_at = case
          when r.expires_at <= now() and not coalesce(r.blocked_until > now(), false)
            then now() + ${ttl} * interval '1 millisecond'
          else r.expires_at end,
        blocked_until = case
          when r.blocked_until > now() then r.blocked_until
          when r.expires_at > now() and r.hits + 1 > ${limit}
            then now() + ${block} * interval '1 millisecond'
          else null end
      returning
        hits,
        ceil(extract(epoch from (expires_at - now())))::int as expires_in,
        ceil(extract(epoch from (blocked_until - now())))::int as blocked_in`;
    const blockedIn = row?.blocked_in ?? 0;
    return {
      totalHits: row?.hits ?? 1,
      timeToExpire: Math.max(0, row?.expires_in ?? 0),
      isBlocked: blockedIn > 0,
      timeToBlockExpire: Math.max(0, blockedIn),
    };
  }

  /** Drops counters that ended, so the table stays small. */
  async sweep(): Promise<void> {
    await this.sql`
      delete from rate_limits
      where expires_at < now() - interval '1 minute'
        and (blocked_until is null or blocked_until < now())`;
  }
}

/**
 * Counts per account when someone is signed in, otherwise per client address (IPv6 per /64). The
 * address is
 * `request.ip`, which Fastify takes from X-Forwarded-For only when the ingress sent the request
 * (`trustProxy`), so a client cannot pick its own address.
 */
@Injectable()
export class BookmeThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const request = req as unknown as BookmeRequest;
    return request.auth ? `user:${request.auth.userId}` : clientKey(request.ip);
  }
}

/** The stricter limit of bookings and sign-in; `factor` scales it for one route. */
export const strictLimit =
  (factor = 1) =>
  (context: ExecutionContext): number =>
    factor * (context.switchToHttp().getRequest<BookmeRequest>().strictLimit ?? 10);
