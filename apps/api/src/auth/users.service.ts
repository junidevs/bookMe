import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../database/audit.service.ts';
import { SQL, type Sql } from '../database/database.ts';
import type { Claims } from './oidc.service.ts';

@Injectable()
export class UsersService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /**
   * The account is known by `sub`. A salon waiting for its owner's e-mail is bound to the account
   * on the first sign-in with that address verified; after that only `sub` counts. An account
   * without a salon takes the oldest open staff invitation for its verified e-mail. One salon
   * per account.
   */
  async signIn(claims: Claims, requestId: string): Promise<string> {
    return this.sql.begin(async (tx) => {
      const [user] = await tx<{ id: string }[]>`
        insert into users (sub, email, name) values (${claims.sub}, ${claims.email}, ${claims.name})
        on conflict (sub) do update set email = excluded.email, name = excluded.name
        returning id`;
      if (!user) throw new Error('user upsert failed');
      if (claims.email && claims.emailVerified) {
        const claimed = await tx<{ id: string }[]>`
          update businesses set owner_user_id = ${user.id}
          where owner_user_id is null and lower(owner_email) = ${claims.email}
            and not exists (select 1 from businesses where owner_user_id = ${user.id})
            and not exists (select 1 from business_staff where user_id = ${user.id})
          returning id`;
        for (const business of claimed) {
          await this.audit.record('business_claimed', {
            userId: user.id,
            businessId: business.id,
            requestId,
          });
        }
        const [joined] = await tx<{ id: string; business_id: string }[]>`
          update staff_invitations set accepted_at = now(), accepted_by = ${user.id}
          where id = (
            select i.id from staff_invitations i
            where i.email = ${claims.email} and i.accepted_at is null and i.revoked_at is null
              and i.expires_at > now()
              and not exists (select 1 from businesses where owner_user_id = ${user.id})
              and not exists (select 1 from business_staff where user_id = ${user.id})
            order by i.created_at
            limit 1
            for update skip locked
          )
          returning id, business_id`;
        if (joined) {
          await tx`
            insert into business_staff (business_id, user_id)
            values (${joined.business_id}, ${user.id})`;
          await this.audit.record('staff_joined', {
            userId: user.id,
            businessId: joined.business_id,
            targetId: joined.id,
            requestId,
          });
        }
      }
      return user.id;
    });
  }
}
