import {
  addDays,
  demoBusiness,
  demoReviews,
  localDate,
  weekdayOf,
  zonedToUtc,
} from '@bookme/contracts';
import type { Sql } from './database.ts';

/** Demo visits of one day: [service index, local start time]. They follow each service's slots. */
const dayPlans: readonly (readonly [number, string])[][] = [
  [
    [0, '09:00'],
    [1, '13:00'],
    [2, '16:00'],
  ],
  [
    [2, '09:30'],
    [0, '11:15'],
    [1, '15:00'],
  ],
  [
    [1, '09:00'],
    [0, '12:00'],
    [2, '15:30'],
  ],
  [
    [0, '09:45'],
    [2, '13:00'],
    [0, '15:00'],
  ],
];

const customers = [
  ['Ewa Nowak', 'ewa@example.com'],
  ['Piotr Wiśniewski', 'piotr@example.com'],
  ['Zofia Lis', 'zofia@example.com'],
  ['Jan Kowalski', 'jan@example.com'],
  ['Maja Zielińska', 'maja@example.com'],
] as const;

export interface SeedOptions {
  ownerEmail: string;
  now?: Date;
}

/**
 * Creates or updates the demo salon. Run again, it replaces only demo bookings (`demo = true`);
 * real bookings stay untouched, and a demo visit that would clash with a real one is skipped.
 */
export async function seed(
  sql: Sql,
  options: SeedOptions,
): Promise<{ business: string; bookings: number }> {
  const now = options.now ?? new Date();
  const b = demoBusiness;
  return sql.begin(async (tx) => {
    const [business] = await tx<{ id: string }[]>`
      insert into businesses (slug, name, time_zone, owner_email)
      values (${b.slug}, ${b.name}, ${b.timeZone}, ${options.ownerEmail})
      on conflict (slug) do update set name = excluded.name, time_zone = excluded.time_zone,
        owner_email = coalesce(businesses.owner_email, excluded.owner_email)
      returning id`;
    if (!business) throw new Error('seed: no business');
    const id = business.id;

    await tx`delete from opening_hours where business_id = ${id}`;
    for (const h of b.openingHours) {
      await tx`insert into opening_hours (business_id, weekday, opens, closes)
               values (${id}, ${h.weekday}, ${h.opens}, ${h.closes})`;
    }
    for (const [position, s] of b.services.entries()) {
      await tx`
        insert into services (id, business_id, position, name_pl, name_en, icon, duration_minutes,
                              price_minor, currency)
        values (${s.id}, ${id}, ${position}, ${s.name.pl}, ${s.name.en}, ${s.icon},
                ${s.durationMinutes}, ${s.priceMinor}, ${s.currency})
        on conflict (id) do update set position = excluded.position, name_pl = excluded.name_pl,
          name_en = excluded.name_en, icon = excluded.icon,
          duration_minutes = excluded.duration_minutes, price_minor = excluded.price_minor,
          currency = excluded.currency`;
    }
    for (const r of demoReviews) {
      await tx`
        insert into reviews (id, business_id, author, rating, body, created_at)
        values (${r.id}, ${id}, ${r.author}, ${r.rating}, ${r.text}, ${r.createdAt})
        on conflict (id) do update set author = excluded.author, rating = excluded.rating,
          body = excluded.body`;
    }

    await tx`delete from bookings where business_id = ${id} and demo`;
    let count = 0;
    const today = localDate(now, b.timeZone);
    for (let d = 0; d < 7; d++) {
      const date = addDays(today, d);
      if (!b.openingHours.some((h) => h.weekday === weekdayOf(date))) continue;
      for (const [i, [serviceIndex, time]] of (dayPlans[d % dayPlans.length] ?? []).entries()) {
        const service = b.services[serviceIndex];
        const [name, email] = customers[(d + i) % customers.length] ?? customers[0];
        if (!service) continue;
        const startsAt = zonedToUtc(date, time, b.timeZone);
        const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);
        const inserted = await tx`
          insert into bookings (business_id, service_id, starts_at, ends_at, customer_name,
                                customer_email, demo)
          values (${id}, ${service.id}, ${startsAt}, ${endsAt}, ${name}, ${email}, true)
          on conflict do nothing`;
        count += inserted.count;
      }
    }
    return { business: b.slug, bookings: count };
  });
}
