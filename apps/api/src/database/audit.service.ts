import { Inject, Injectable } from '@nestjs/common';
import { SQL, type Sql } from './database.ts';

export type AuditAction =
  | 'login'
  | 'login_failed'
  | 'logout'
  | 'booking_cancelled'
  | 'business_claimed'
  | 'staff_invited'
  | 'staff_invitation_revoked'
  | 'staff_joined'
  | 'staff_removed';

/** Records who did what. Never personal data: ids only. */
@Injectable()
export class AuditService {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  async record(
    action: AuditAction,
    ids: { userId?: string; businessId?: string; targetId?: string; requestId?: string } = {},
  ): Promise<void> {
    await this.sql`
      insert into audit_log (action, user_id, business_id, target_id, request_id)
      values (${action}, ${ids.userId ?? null}, ${ids.businessId ?? null},
              ${ids.targetId ?? null}, ${ids.requestId ?? null})`;
  }
}
