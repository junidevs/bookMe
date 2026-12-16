import { Body, Controller, Get, HttpCode, Inject, Param, Post, Req } from '@nestjs/common';
import {
  bookingIdParamsSchema,
  createInvitationSchema,
  userIdParamsSchema,
  type CreateInvitation,
  type Invitation,
  type TeamResponse,
} from '@bookme/contracts';
import { ApiException } from '../common/errors.ts';
import type { AuthContext, BookmeRequest } from '../common/http.ts';
import { AuditService } from '../database/audit.service.ts';
import { SQL, type Sql } from '../database/database.ts';

/** Enough for a salon; stops one account from filling the table. */
export const MAX_OPEN_INVITATIONS = 20;
export const MAX_STAFF = 50;
const INVITATION_DAYS = 7;

interface InvitationRow {
  id: string;
  email: string;
  created_at: Date;
  expires_at: Date;
}

const toInvitation = (r: InvitationRow): Invitation => ({
  id: r.id,
  email: r.email,
  createdAt: r.created_at.toISOString(),
  expiresAt: r.expires_at.toISOString(),
});

/** Only the owner manages the team. Staff, other salons and strangers get the same 403. */
function ownedBusiness(request: BookmeRequest): NonNullable<AuthContext['business']> {
  const business = request.auth?.business;
  if (!business || business.role !== 'owner') throw new ApiException('forbidden', 403);
  return business;
}

/** Every query is filtered by the salon of the signed-in owner. */
@Controller('api/v1/panel/team')
export class TeamController {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  @Get()
  async team(@Req() request: BookmeRequest): Promise<TeamResponse> {
    const business = ownedBusiness(request);
    const members = await this.sql<
      {
        user_id: string;
        name: string | null;
        email: string | null;
        role: 'owner' | 'staff';
        since: Date;
      }[]
    >`
      select u.id as user_id, u.name, u.email, 'owner' as role, u.created_at as since
      from businesses b join users u on u.id = b.owner_user_id
      where b.id = ${business.id}
      union all
      select u.id, u.name, u.email, 'staff', m.created_at
      from business_staff m join users u on u.id = m.user_id
      where m.business_id = ${business.id}
      order by role, since`;
    const invitations = await this.sql<InvitationRow[]>`
      select id, email, created_at, expires_at from staff_invitations
      where business_id = ${business.id} and accepted_at is null and revoked_at is null
        and expires_at > now()
      order by created_at`;
    return {
      members: members.map((m) => ({
        userId: m.user_id,
        name: m.name ?? '',
        email: m.email ?? '',
        role: m.role,
        since: m.since.toISOString(),
      })),
      invitations: invitations.map(toInvitation),
    };
  }

  /** Inviting the same address again returns the open invitation. */
  @Post('invitations')
  @HttpCode(201)
  async invite(
    @Req() request: BookmeRequest,
    @Body({ schema: createInvitationSchema }) body: CreateInvitation,
  ): Promise<Invitation> {
    const business = ownedBusiness(request);
    const email = body.email.toLowerCase();
    return this.sql.begin(async (tx) => {
      // One invitation at a time per salon, so the limits below hold under concurrency.
      await tx`select 1 from businesses where id = ${business.id} for update`;
      const [member] = await tx<{ one: number }[]>`
        select 1 as one from businesses b join users u on u.id = b.owner_user_id
        where b.id = ${business.id} and u.email = ${email}
        union all
        select 1 from business_staff m join users u on u.id = m.user_id
        where m.business_id = ${business.id} and u.email = ${email}`;
      if (member) throw new ApiException('already_member', 409);

      // An expired invitation no longer blocks a new one for the same address.
      await tx`
        update staff_invitations set revoked_at = now()
        where business_id = ${business.id} and email = ${email} and accepted_at is null
          and revoked_at is null and expires_at <= now()`;
      const [open] = await tx<InvitationRow[]>`
        select id, email, created_at, expires_at from staff_invitations
        where business_id = ${business.id} and email = ${email}
          and accepted_at is null and revoked_at is null`;
      if (open) return toInvitation(open);

      const [counts] = await tx<{ invitations: number; staff: number }[]>`
        select
          (select count(*)::int from staff_invitations
           where business_id = ${business.id} and accepted_at is null and revoked_at is null) as invitations,
          (select count(*)::int from business_staff where business_id = ${business.id}) as staff`;
      if (
        (counts?.invitations ?? 0) >= MAX_OPEN_INVITATIONS ||
        (counts?.staff ?? 0) + (counts?.invitations ?? 0) >= MAX_STAFF
      ) {
        throw new ApiException('limit_reached', 409);
      }
      const [created] = await tx<InvitationRow[]>`
        insert into staff_invitations (business_id, email, invited_by, expires_at)
        values (${business.id}, ${email}, ${request.auth?.userId ?? null},
                now() + ${INVITATION_DAYS} * interval '1 day')
        returning id, email, created_at, expires_at`;
      if (!created) throw new Error('invitation insert failed');
      await this.audit.record('staff_invited', {
        userId: request.auth?.userId,
        businessId: business.id,
        targetId: created.id,
        requestId: request.id,
      });
      return toInvitation(created);
    });
  }

  @Post('invitations/:id/revoke')
  @HttpCode(200)
  async revoke(
    @Req() request: BookmeRequest,
    @Param({ schema: bookingIdParamsSchema }) params: { id: string },
  ): Promise<{ ok: boolean }> {
    const business = ownedBusiness(request);
    const [row] = await this.sql<{ id: string }[]>`
      update staff_invitations set revoked_at = now()
      where id = ${params.id} and business_id = ${business.id}
        and accepted_at is null and revoked_at is null
      returning id`;
    // Another salon's invitation looks exactly like a missing one.
    if (!row) throw new ApiException('not_found', 404);
    await this.audit.record('staff_invitation_revoked', {
      userId: request.auth?.userId,
      businessId: business.id,
      targetId: row.id,
      requestId: request.id,
    });
    return { ok: true };
  }

  /** Takes effect on the next request: sessions resolve the salon every time. */
  @Post('members/:userId/remove')
  @HttpCode(200)
  async remove(
    @Req() request: BookmeRequest,
    @Param({ schema: userIdParamsSchema }) params: { userId: string },
  ): Promise<{ ok: boolean }> {
    const business = ownedBusiness(request);
    const [row] = await this.sql<{ user_id: string }[]>`
      delete from business_staff
      where business_id = ${business.id} and user_id = ${params.userId}
      returning user_id`;
    // The owner is not staff, so cannot be removed here; another salon's staff is "not found".
    if (!row) throw new ApiException('not_found', 404);
    await this.audit.record('staff_removed', {
      userId: request.auth?.userId,
      businessId: business.id,
      targetId: row.user_id,
      requestId: request.id,
    });
    return { ok: true };
  }
}
