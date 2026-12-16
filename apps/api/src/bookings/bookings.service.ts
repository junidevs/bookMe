import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { isSlotStart, type Booking, type CreateBooking } from '@bookme/contracts';
import { BusinessesService } from '../businesses/businesses.service.ts';
import { ApiException } from '../common/errors.ts';
import { pgCode, pgCodes, SQL, type Sql } from '../database/database.ts';

interface BookingRow {
  id: string;
  service_id: string;
  starts_at: Date;
  ends_at: Date;
  status: 'confirmed' | 'cancelled';
  request_hash: string | null;
}

const toBooking = (row: BookingRow): Booking => ({
  id: row.id,
  serviceId: row.service_id,
  startsAt: row.starts_at.toISOString(),
  endsAt: row.ends_at.toISOString(),
  status: row.status,
});

@Injectable()
export class BookingsService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(BusinessesService) private readonly businesses: BusinessesService,
  ) {}

  async create(
    slug: string,
    input: CreateBooking,
    idempotencyKey: string | null,
    now = new Date(),
  ): Promise<Booking> {
    const business = await this.businesses.findBySlug(slug);
    const service = business.services.find((s) => s.id === input.serviceId);
    if (!service) throw new ApiException('not_found', 404);

    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify([
          service.id,
          startsAt.toISOString(),
          input.customer.name,
          input.customer.email,
        ]),
      )
      .digest('hex');

    const replay = async (): Promise<Booking | null> => {
      if (!idempotencyKey) return null;
      const [existing] = await this.sql<BookingRow[]>`
        select id, service_id, starts_at, ends_at, status, request_hash from bookings
        where business_id = ${business.id} and idempotency_key = ${idempotencyKey}`;
      if (!existing) return null;
      if (existing.request_hash !== requestHash)
        throw new ApiException('idempotency_conflict', 422);
      return toBooking(existing);
    };

    const previous = await replay();
    if (previous) return previous;

    if (
      startsAt.getTime() <= now.getTime() ||
      !isSlotStart(startsAt, business.timeZone, business.openingHours, service.durationMinutes)
    ) {
      throw new ApiException('slot_unavailable', 422);
    }

    try {
      const [row] = await this.sql<BookingRow[]>`
        insert into bookings (business_id, service_id, starts_at, ends_at, customer_name,
                              customer_email, lang, idempotency_key, request_hash)
        values (${business.id}, ${service.id}, ${startsAt}, ${endsAt}, ${input.customer.name},
                ${input.customer.email}, ${input.lang ?? 'pl'}, ${idempotencyKey}, ${requestHash})
        returning id, service_id, starts_at, ends_at, status, request_hash`;
      if (!row) throw new Error('insert returned nothing');
      return toBooking(row);
    } catch (error) {
      const code = pgCode(error);
      if (code === pgCodes.uniqueViolation || code === pgCodes.exclusionViolation) {
        // The same request sent twice at once: the second one gets the first one's booking.
        const same = await replay();
        if (same) return same;
        if (code === pgCodes.exclusionViolation) throw new ApiException('slot_taken', 409);
      }
      throw error;
    }
  }
}
