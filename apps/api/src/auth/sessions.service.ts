import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthContext } from '../common/http.ts';
import { SQL, type Sql } from '../database/database.ts';
import { ENV, type Env } from '../env.ts';
import { cookieName, parseCookies, serializeCookie } from './cookies.ts';

/** Tokens are stored only as a hash; the algorithm comes from SESSION_HASH_ALGORITHM. */
export const hashToken = (token: string, algorithm = 'sha256'): Buffer =>
  createHash(algorithm).update(token).digest();

/** Sessions live in the database; the browser holds only a random token in an HttpOnly cookie. */
@Injectable()
export class SessionsService {
  readonly secure: boolean;
  readonly cookie: string;

  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(ENV) private readonly env: Env,
  ) {
    this.secure = new URL(env.PUBLIC_URL).protocol === 'https:';
    this.cookie = cookieName('bookme_session', this.secure);
  }

  /** A new token on every sign-in, so an old or planted one never becomes valid. */
  async create(userId: string): Promise<{ token: string; setCookie: string }> {
    const token = randomBytes(32).toString('base64url');
    const ttlSeconds = this.env.SESSION_TTL_HOURS * 3600;
    await this.sql`
      insert into sessions (token_hash, user_id, expires_at)
      values (${hashToken(token, this.env.SESSION_HASH_ALGORITHM)}, ${userId}, now() + ${ttlSeconds} * interval '1 second')`;
    return {
      token,
      setCookie: serializeCookie(this.cookie, token, { secure: this.secure, maxAge: ttlSeconds }),
    };
  }

  tokenFrom(cookieHeader: string | undefined): string | null {
    const token = parseCookies(cookieHeader).get(this.cookie);
    return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
  }

  async resolve(token: string): Promise<AuthContext | null> {
    const sessionHash = hashToken(token, this.env.SESSION_HASH_ALGORITHM);
    const [row] = await this.sql<
      {
        user_id: string;
        email: string | null;
        name: string | null;
        business_id: string | null;
        slug: string | null;
        business_name: string | null;
        time_zone: string | null;
        role: 'owner' | 'staff' | null;
      }[]
    >`
      select u.id as user_id, u.email, u.name,
             b.id as business_id, b.slug, b.name as business_name, b.time_zone, b.role
      from sessions s
      join users u on u.id = s.user_id
      left join lateral (
        select o.id, o.slug, o.name, o.time_zone, 'owner' as role
        from businesses o where o.owner_user_id = u.id
        union all
        select w.id, w.slug, w.name, w.time_zone, 'staff' as role
        from business_staff m join businesses w on w.id = m.business_id
        where m.user_id = u.id
        limit 1
      ) b on true
      where s.token_hash = ${sessionHash} and s.revoked_at is null and s.expires_at > now()`;
    if (!row) return null;
    return {
      sessionHash,
      userId: row.user_id,
      email: row.email,
      name: row.name,
      business:
        row.business_id && row.slug && row.business_name && row.time_zone && row.role
          ? {
              id: row.business_id,
              slug: row.slug,
              name: row.business_name,
              timeZone: row.time_zone,
              role: row.role,
            }
          : null,
    };
  }

  async revoke(sessionHash: Buffer): Promise<void> {
    await this.sql`
      update sessions set revoked_at = now()
      where token_hash = ${sessionHash} and revoked_at is null`;
  }

  clearCookie(): string {
    return serializeCookie(this.cookie, '', { secure: this.secure, maxAge: 0 });
  }

  async sweep(): Promise<void> {
    await this.sql`delete from sessions where expires_at < now() - interval '7 days'`;
    await this.sql`delete from auth_flows where expires_at < now()`;
  }
}
