/**
 * Time helpers shared by the API, the mocks and the widgets. The API speaks UTC; the business
 * lives in its own time zone. Built only on `Intl`, so it runs everywhere.
 */
import type { OpeningHours } from './schemas.ts';

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** ISO weekday: 1 is Monday. */
  weekday: number;
}

const weekdays: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function zonedParts(instant: Date, timeZone: string): ZonedParts {
  const parts: Record<string, string> = {};
  for (const p of formatter(timeZone).formatToParts(instant)) parts[p.type] = p.value;
  return {
    year: Number(parts['year']),
    month: Number(parts['month']),
    day: Number(parts['day']),
    hour: Number(parts['hour']),
    minute: Number(parts['minute']),
    weekday: weekdays[parts['weekday'] ?? ''] ?? 1,
  };
}

function offsetMs(instant: Date, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(instant.getTime() / 60_000) * 60_000;
}

/** The instant at a wall-clock date and time (`YYYY-MM-DD`, `HH:MM`) in a time zone. */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  const [h = 0, mi = 0] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let result = guess - offsetMs(new Date(guess), timeZone);
  const second = guess - offsetMs(new Date(result), timeZone);
  if (second !== result) result = second;
  return new Date(result);
}

/** `YYYY-MM-DD` of an instant in a time zone. */
export function localDate(instant: Date, timeZone: string): string {
  const p = zonedParts(instant, timeZone);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Minutes since local midnight of an instant in a time zone. */
export function localMinutes(instant: Date, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  return p.hour * 60 + p.minute;
}

/** ISO weekday (1 is Monday) of a calendar date. */
export function weekdayOf(date: string): number {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 ? 7 : day;
}

export function addDays(date: string, days: number): string {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function hoursOn(openingHours: readonly OpeningHours[], date: string): OpeningHours | null {
  const weekday = weekdayOf(date);
  return openingHours.find((h) => h.weekday === weekday) ?? null;
}

export interface Interval {
  startsAt: Date;
  endsAt: Date;
}

export interface SlotInput {
  date: string;
  timeZone: string;
  openingHours: readonly OpeningHours[];
  durationMinutes: number;
  /** Confirmed bookings of the business that may overlap the day. */
  taken: readonly Interval[];
  now: Date;
}

export interface BuiltSlot {
  startsAt: string;
  endsAt: string;
  free: boolean;
}

/**
 * Slots follow one another from opening, every `durationMinutes`, and end before closing.
 * Past slots are left out.
 */
export function buildSlots(input: SlotInput): BuiltSlot[] {
  const hours = hoursOn(input.openingHours, input.date);
  if (!hours) return [];
  const open = zonedToUtc(input.date, hours.opens, input.timeZone).getTime();
  const close = zonedToUtc(input.date, hours.closes, input.timeZone).getTime();
  const step = input.durationMinutes * 60_000;
  const slots: BuiltSlot[] = [];
  for (let start = open; start + step <= close; start += step) {
    if (start < input.now.getTime()) continue;
    const end = start + step;
    const free = !input.taken.some((b) => b.startsAt.getTime() < end && b.endsAt.getTime() > start);
    slots.push({
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(end).toISOString(),
      free,
    });
  }
  return slots;
}

/** Whether `startsAt` is one of the slots of its day, so a booking cannot start anywhere. */
export function isSlotStart(
  startsAt: Date,
  timeZone: string,
  openingHours: readonly OpeningHours[],
  durationMinutes: number,
): boolean {
  const date = localDate(startsAt, timeZone);
  const slots = buildSlots({
    date,
    timeZone,
    openingHours,
    durationMinutes,
    taken: [],
    now: new Date(0),
  });
  return slots.some((s) => s.startsAt === startsAt.toISOString());
}
