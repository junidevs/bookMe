import { describe, expect, it } from 'vitest';
import { buildSlots, demoBusiness, isSlotStart, localDate, zonedToUtc } from '../src/index.ts';

const tz = 'Europe/Warsaw';
const hours = demoBusiness.openingHours;

describe('zonedToUtc', () => {
  it('converts winter and summer wall time', () => {
    expect(zonedToUtc('2026-12-17', '09:00', tz).toISOString()).toBe('2026-12-17T08:00:00.000Z');
    expect(zonedToUtc('2026-07-01', '09:00', tz).toISOString()).toBe('2026-07-01T07:00:00.000Z');
  });
  it('survives the day clocks go back', () => {
    expect(zonedToUtc('2026-10-25', '09:00', tz).toISOString()).toBe('2026-10-25T08:00:00.000Z');
  });
  it('gives the local date of an instant', () => {
    expect(localDate(new Date('2026-12-16T23:30:00Z'), tz)).toBe('2026-12-17');
  });
});

describe('buildSlots', () => {
  const base = { timeZone: tz, openingHours: hours, taken: [], now: new Date(0) };
  it('steps by the service length and ends before closing', () => {
    const slots = buildSlots({ ...base, date: '2026-12-17', durationMinutes: 45 });
    expect(slots).toHaveLength(10);
    expect(slots[0]?.startsAt).toBe('2026-12-17T08:00:00.000Z');
    expect(slots.at(-1)?.endsAt).toBe('2026-12-17T15:30:00.000Z');
    const colouring = buildSlots({ ...base, date: '2026-12-17', durationMinutes: 120 });
    expect(colouring).toHaveLength(4);
  });
  it('has no slots on Sunday', () => {
    expect(buildSlots({ ...base, date: '2026-12-20', durationMinutes: 30 })).toEqual([]);
  });
  it('leaves out past slots and marks taken ones', () => {
    const slots = buildSlots({
      ...base,
      date: '2026-12-17',
      durationMinutes: 45,
      now: new Date('2026-12-17T09:00:00Z'),
      taken: [
        { startsAt: new Date('2026-12-17T10:00:00Z'), endsAt: new Date('2026-12-17T10:30:00Z') },
      ],
    });
    expect(slots[0]?.startsAt).toBe('2026-12-17T09:30:00.000Z');
    expect(slots.filter((s) => !s.free).map((s) => s.startsAt)).toEqual([
      '2026-12-17T09:30:00.000Z',
      '2026-12-17T10:15:00.000Z',
    ]);
  });
  it('accepts only real slot starts', () => {
    expect(isSlotStart(new Date('2026-12-17T08:45:00Z'), tz, hours, 45)).toBe(true);
    expect(isSlotStart(new Date('2026-12-17T08:50:00Z'), tz, hours, 45)).toBe(false);
    expect(isSlotStart(new Date('2026-12-20T08:00:00Z'), tz, hours, 45)).toBe(false);
  });
});
