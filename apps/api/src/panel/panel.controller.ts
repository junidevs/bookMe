import { Controller, Get, HttpCode, Inject, Module, Param, Post, Query, Req } from '@nestjs/common';
import {
  addDays,
  bookingIdParamsSchema,
  localDate,
  panelBookingsQuerySchema,
  zonedToUtc,
  type PanelBooking,
  type PanelBookingsQuery,
  type PanelBookingsResponse,
} from '@bookme/contracts';
import { ApiException } from '../common/errors.ts';
import type { AuthContext, BookmeRequest } from '../common/http.ts';
import { AuditService } from '../database/audit.service.ts';
import { SQL, type Sql } from '../database/database.ts';
import { TeamController } from './team.controller.ts';

interface Row {
  id: string;
  starts_at: Date;
  ends_at: Date;
  status: 'confirmed' | 'cancelled';
  service_id: string;
  name_pl: string;
  name_en: string;
  customer_name: string;
  customer_email: string;
}

const toPanelBooking = (r: Row): PanelBooking => ({
  id: r.id,
  startsAt: r.starts_at.toISOString(),
  endsAt: r.ends_at.toISOString(),
  status: r.status,
  service: { id: r.service_id, name: { pl: r.name_pl, en: r.name_en } },
  customer: { name: r.customer_name, email: r.customer_email },
});

function ownBusiness(request: BookmeRequest): NonNullable<AuthContext['business']> {
  const business = request.auth?.business;
  if (!business) throw new ApiException('forbidden', 403);
  return business;
}

/** Every query is filtered by the salon of the signed-in owner or staff member. */
@Controller('api/v1/panel/bookings')
export class PanelController {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  @Get()
  async list(
    @Req() request: BookmeRequest,
    @Query({ schema: panelBookingsQuerySchema }) query: PanelBookingsQuery,
  ): Promise<PanelBookingsResponse> {
    const business = ownBusiness(request);
    const from = query.from ?? localDate(new Date(), business.timeZone);
    const days = query.days ?? 7;
    const limit = query.limit ?? 100;
    const start = zonedToUtc(from, '00:00', business.timeZone);
    const end = zonedToUtc(addDays(from, days), '00:00', business.timeZone);
    const rows = await this.sql<Row[]>`
      select b.id, b.starts_at, b.ends_at, b.status, s.id as service_id, s.name_pl, s.name_en,
             b.customer_name, b.customer_email
      from bookings b join services s on s.id = b.service_id
      where b.business_id = ${business.id} and b.starts_at >= ${start} and b.starts_at < ${end}
      order by b.starts_at, b.created_at
      limit ${limit + 1}`;
    return {
      timeZone: business.timeZone,
      bookings: rows.slice(0, limit).map(toPanelBooking),
      truncated: rows.length > limit,
    };
  }

  @Post(':id/cancel')
  @HttpCode(200)
  async cancel(
    @Req() request: BookmeRequest,
    @Param({ schema: bookingIdParamsSchema }) params: { id: string },
  ): Promise<PanelBooking> {
    const business = ownBusiness(request);
    const [row] = await this.sql<Row[]>`
      with cancelled as (
        update bookings set status = 'cancelled', cancelled_at = coalesce(cancelled_at, now())
        where id = ${params.id} and business_id = ${business.id}
        returning *
      )
      select c.id, c.starts_at, c.ends_at, c.status, s.id as service_id, s.name_pl, s.name_en,
             c.customer_name, c.customer_email
      from cancelled c join services s on s.id = c.service_id`;
    // Another salon's booking looks exactly like a missing one.
    if (!row) throw new ApiException('not_found', 404);
    await this.audit.record('booking_cancelled', {
      userId: request.auth?.userId,
      businessId: business.id,
      targetId: row.id,
      requestId: request.id,
    });
    return toPanelBooking(row);
  }
}

@Module({ controllers: [PanelController, TeamController] })
export class PanelModule {}
