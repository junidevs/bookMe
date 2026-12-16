import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, type PanelBooking } from '@bookme/contracts';
import { groupByDay, reviewsSince, summarizeWeek, teamProblem } from './agenda.ts';

const visit = (id: number, startsAt: string): PanelBooking => ({
  id: `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`,
  startsAt,
  endsAt: startsAt,
  status: 'confirmed',
  service: {
    id: '00000000-0000-4000-8000-000000000100',
    name: { pl: 'Strzyżenie', en: 'Haircut' },
  },
  customer: { name: 'Ola', email: 'ola@example.com' },
});

test('groups visits by the salon day, not the UTC day', () => {
  const groups = groupByDay(
    [
      visit(1, '2026-12-16T22:30:00.000Z'), // 23:30 in Warsaw, still the 16th
      visit(2, '2026-12-16T23:30:00.000Z'), // 00:30 on the 17th in Warsaw
      visit(3, '2026-12-17T08:00:00.000Z'),
    ],
    'Europe/Warsaw',
  );
  assert.deepEqual(
    groups.map((g) => [g.day, g.items.length]),
    [
      ['2026-12-16', 1],
      ['2026-12-17', 2],
    ],
  );
});

test('keeps the order of the API inside a day, and gives nothing for no visits', () => {
  const [day] = groupByDay(
    [visit(1, '2026-07-01T07:00:00.000Z'), visit(2, '2026-07-01T09:00:00.000Z')],
    'Europe/Warsaw',
  );
  assert.deepEqual(
    day?.items.map((v) => v.id.at(-1)),
    ['1', '2'],
  );
  assert.deepEqual(groupByDay([], 'Europe/Warsaw'), []);
});

test('a team error becomes a message, and an expired session a sign-in', () => {
  assert.equal(teamProblem(new ApiError('unauthorized', 401)), 'signed-out');
  assert.equal(teamProblem(new ApiError('already_member', 409)), 'team.alreadyMember');
  assert.equal(teamProblem(new ApiError('limit_reached', 409)), 'team.limitReached');
  assert.equal(teamProblem(new ApiError('validation_failed', 400)), 'team.invalidEmail');
  assert.equal(teamProblem(new ApiError('forbidden', 403)), 'error.generic');
  assert.equal(teamProblem(new ApiError('network', 0)), 'error.generic');
  assert.equal(teamProblem(new TypeError('boom')), 'error.generic');
});

const cut: PanelBooking = { ...visit(9, '2026-12-16T08:00:00.000Z'), status: 'cancelled' };
const priced = [{ id: '00000000-0000-4000-8000-000000000100', priceMinor: 12000, currency: 'PLN' }];
const week = { from: '2026-12-16', days: 7, timeZone: 'Europe/Warsaw' };

test('the week summary counts today, tomorrow, the rest and the cancelled visits', () => {
  const summary = summarizeWeek(
    [
      visit(1, '2026-12-16T08:00:00.000Z'), // 9:00 today, already started at 10:30
      visit(2, '2026-12-16T14:00:00.000Z'), // 15:00 today, still to come
      visit(3, '2026-12-17T09:00:00.000Z'), // tomorrow
      visit(4, '2026-12-20T09:00:00.000Z'),
      cut,
    ],
    priced,
    { ...week, now: new Date('2026-12-16T09:30:00.000Z') },
  );
  assert.equal(summary.today, 2);
  assert.equal(summary.todayLeft, 1);
  assert.equal(summary.tomorrow, 1);
  assert.equal(summary.upcoming, 4);
  assert.equal(summary.cancelled, 1);
  // Cancelled visits earn nothing.
  assert.equal(summary.revenueMinor, 4 * 12000);
  assert.equal(summary.currency, 'PLN');
  assert.deepEqual(
    summary.perDay.map((d) => d.count),
    [2, 1, 0, 0, 1, 0, 0],
  );
  assert.equal(summary.perDay[6]?.day, '2026-12-22');
  assert.deepEqual(
    summary.next.map((v) => v.id.at(-1)),
    ['2', '3', '4'],
  );
});

test('without the list of services the revenue is unknown, not zero', () => {
  const summary = summarizeWeek([visit(1, '2026-12-17T09:00:00.000Z')], null, {
    ...week,
    now: new Date('2026-12-16T09:30:00.000Z'),
  });
  assert.equal(summary.revenueMinor, null);
  assert.equal(summary.currency, null);
});

test('the next visits are the soonest ones, at most the limit', () => {
  const visits = [5, 3, 4, 1, 2].map((d) => visit(d, `2026-12-1${6 + (d % 4)}T1${d}:00:00.000Z`));
  const summary = summarizeWeek(visits, priced, {
    ...week,
    now: new Date('2026-12-16T00:00:00.000Z'),
    nextLimit: 2,
  });
  assert.equal(summary.next.length, 2);
  assert.ok(Date.parse(summary.next[0]!.startsAt) <= Date.parse(summary.next[1]!.startsAt));
});

test('counts the reviews of the last days', () => {
  const since = new Date('2026-11-16T00:00:00.000Z');
  assert.equal(
    reviewsSince(
      [{ createdAt: '2026-12-01T10:00:00.000Z' }, { createdAt: '2026-10-01T10:00:00.000Z' }],
      since,
    ),
    1,
  );
});
