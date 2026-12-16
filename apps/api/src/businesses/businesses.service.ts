import { Inject, Injectable } from '@nestjs/common';
import {
  addDays,
  buildSlots,
  localDate,
  type Business,
  type Interval,
  type NextSlotsResponse,
  type SlotsResponse,
} from '@bookme/contracts';
import { ApiException } from '../common/errors.ts';
import { SQL, type Sql } from '../database/database.ts';

export type StoredBusiness = Business & { id: string };

interface BusinessRow {
  id: string;
  slug: string;
  name: string;
  time_zone: string;
}

@Injectable()
export class BusinessesService {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  async findBySlug(slug: string): Promise<StoredBusiness> {
    const [row] = await this.sql<BusinessRow[]>`
      select id, slug, name, time_zone from businesses where slug = ${slug}`;
    if (!row) throw new ApiException('not_found', 404);
    const [hours, services] = await Promise.all([
      this.sql<{ weekday: number; opens: string; closes: string }[]>`
        select weekday, to_char(opens, 'HH24:MI') as opens, to_char(closes, 'HH24:MI') as closes
        from opening_hours where business_id = ${row.id} order by weekday`,
      this.sql<
        {
          id: string;
          name_pl: string;
          name_en: string;
          icon: 'haircut' | 'colouring' | 'blowDry';
          duration_minutes: number;
          price_minor: number;
          currency: string;
        }[]
      >`
        select id, name_pl, name_en, icon, duration_minutes, price_minor, currency
        from services where business_id = ${row.id} order by position`,
    ]);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      timeZone: row.time_zone,
      openingHours: hours.map((h) => ({ weekday: h.weekday, opens: h.opens, closes: h.closes })),
      services: services.map((s) => ({
        id: s.id,
        name: { pl: s.name_pl, en: s.name_en },
        icon: s.icon,
        durationMinutes: s.duration_minutes,
        priceMinor: s.price_minor,
        currency: s.currency.trim(),
      })),
    };
  }

  /** Confirmed bookings that overlap a range. */
  async taken(businessId: string, from: Date, to: Date): Promise<Interval[]> {
    const rows = await this.sql<{ starts_at: Date; ends_at: Date }[]>`
      select starts_at, ends_at from bookings
      where business_id = ${businessId} and status = 'confirmed'
        and starts_at < ${to} and ends_at > ${from}`;
    return rows.map((r) => ({ startsAt: r.starts_at, endsAt: r.ends_at }));
  }

  async slots(
    slug: string,
    serviceId: string,
    date: string,
    now = new Date(),
  ): Promise<SlotsResponse> {
    const business = await this.findBySlug(slug);
    const service = business.services.find((s) => s.id === serviceId);
    if (!service) throw new ApiException('not_found', 404);
    const dayStart = new Date(`${date}T00:00:00Z`);
    const taken = await this.taken(
      business.id,
      new Date(dayStart.getTime() - 86_400_000),
      new Date(dayStart.getTime() + 2 * 86_400_000),
    );
    return {
      date,
      timeZone: business.timeZone,
      serviceId,
      slots: buildSlots({
        date,
        timeZone: business.timeZone,
        openingHours: business.openingHours,
        durationMinutes: service.durationMinutes,
        taken,
        now,
      }),
    };
  }

  /** The nearest free slots of each service, looking up to four weeks ahead. */
  async nextSlots(slug: string, limit: number, now = new Date()): Promise<NextSlotsResponse> {
    const business = await this.findBySlug(slug);
    const today = localDate(now, business.timeZone);
    const horizon = 28;
    const taken = await this.taken(
      business.id,
      now,
      new Date(now.getTime() + (horizon + 1) * 86_400_000),
    );
    return {
      timeZone: business.timeZone,
      services: business.services.map((service) => {
        const found: { startsAt: string; endsAt: string }[] = [];
        for (let d = 0; d < horizon && found.length < limit; d++) {
          for (const slot of buildSlots({
            date: addDays(today, d),
            timeZone: business.timeZone,
            openingHours: business.openingHours,
            durationMinutes: service.durationMinutes,
            taken,
            now,
          })) {
            if (!slot.free) continue;
            found.push({ startsAt: slot.startsAt, endsAt: slot.endsAt });
            if (found.length === limit) break;
          }
        }
        return { serviceId: service.id, slots: found };
      }),
    };
  }
}
