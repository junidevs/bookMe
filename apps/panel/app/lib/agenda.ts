import { ApiError, addDays, localDate, type PanelBooking } from '@bookme/contracts';
import type { MessageKey } from '@bookme/i18n';

export interface AgendaDay {
  /** `YYYY-MM-DD` in the salon's time zone. */
  day: string;
  items: PanelBooking[];
}

/** Visits grouped by the salon's calendar day, in the order the API sent them. */
export function groupByDay(bookings: readonly PanelBooking[], timeZone: string): AgendaDay[] {
  const byDay = new Map<string, PanelBooking[]>();
  for (const booking of bookings) {
    const day = localDate(new Date(booking.startsAt), timeZone);
    byDay.set(day, [...(byDay.get(day) ?? []), booking]);
  }
  return [...byDay].map(([day, items]) => ({ day, items }));
}

/** What the team section says about a failed request; `signed-out` sends the owner to sign in. */
export function teamProblem(error: unknown): MessageKey | 'signed-out' {
  if (error instanceof ApiError && error.status === 401) return 'signed-out';
  const code = error instanceof ApiError ? error.code : null;
  switch (code) {
    case 'already_member':
      return 'team.alreadyMember';
    case 'limit_reached':
      return 'team.limitReached';
    case 'validation_failed':
      return 'team.invalidEmail';
    default:
      return 'error.generic';
  }
}

export interface PricedService {
  id: string;
  priceMinor: number;
  currency: string;
}

export interface WeekSummary {
  /** Confirmed visits today, and how many of them have not started yet. */
  today: number;
  todayLeft: number;
  tomorrow: number;
  /** Confirmed visits from today on, within the loaded days. */
  upcoming: number;
  cancelled: number;
  /** Sum of the prices of confirmed visits, in minor units, or null without prices. */
  revenueMinor: number | null;
  currency: string | null;
  /** Every loaded day, also days without visits, with its confirmed visits. */
  perDay: { day: string; count: number }[];
  /** The next confirmed visits that have not started yet, soonest first. */
  next: PanelBooking[];
}

/**
 * The dashboard's numbers from one week of the agenda. Prices come from the public list of
 * services; a visit of a service that is no longer listed counts without a price.
 */
export function summarizeWeek(
  bookings: readonly PanelBooking[],
  services: readonly PricedService[] | null,
  options: { from: string; days: number; now: Date; timeZone: string; nextLimit?: number },
): WeekSummary {
  const today = localDate(options.now, options.timeZone);
  const tomorrow = addDays(today, 1);
  const prices = new Map((services ?? []).map((s) => [s.id, s]));
  const perDay = new Map<string, number>();
  for (let i = 0; i < options.days; i++) perDay.set(addDays(options.from, i), 0);

  const summary: WeekSummary = {
    today: 0,
    todayLeft: 0,
    tomorrow: 0,
    upcoming: 0,
    cancelled: 0,
    revenueMinor: services ? 0 : null,
    currency: services?.[0]?.currency ?? null,
    perDay: [],
    next: [],
  };
  for (const booking of bookings) {
    if (booking.status === 'cancelled') {
      summary.cancelled += 1;
      continue;
    }
    const day = localDate(new Date(booking.startsAt), options.timeZone);
    const started = Date.parse(booking.startsAt) <= options.now.getTime();
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
    if (day >= today) summary.upcoming += 1;
    if (day === today) {
      summary.today += 1;
      if (!started) summary.todayLeft += 1;
    }
    if (day === tomorrow) summary.tomorrow += 1;
    if (!started) summary.next.push(booking);
    const service = prices.get(booking.service.id);
    if (summary.revenueMinor !== null && service) summary.revenueMinor += service.priceMinor;
  }
  summary.perDay = [...perDay].map(([day, count]) => ({ day, count }));
  summary.next = summary.next
    .toSorted((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .slice(0, options.nextLimit ?? 5);
  return summary;
}

/** Reviews written since a moment, e.g. the last 30 days. */
export function reviewsSince(reviews: readonly { createdAt: string }[], since: Date): number {
  return reviews.filter((r) => Date.parse(r.createdAt) >= since.getTime()).length;
}
