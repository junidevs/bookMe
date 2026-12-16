import { describe, expect, it } from 'vitest';
import { createBookingSchema, slotsQuerySchema } from '../src/index.ts';

describe('createBookingSchema', () => {
  const valid = {
    serviceId: '6b1f8a52-1d0e-4c7a-9a43-0c2f6d6b1a01',
    startsAt: '2026-12-17T08:00:00.000Z',
    customer: { name: '  Ola ', email: 'ola@example.com' },
  };
  it('trims names and drops unknown fields', () => {
    const parsed = createBookingSchema.parse({ ...valid, status: 'cancelled', id: 'x' });
    expect(parsed).toEqual({ ...valid, customer: { name: 'Ola', email: 'ola@example.com' } });
  });
  it('rejects an empty body, bad e-mail and a local time without zone', () => {
    expect(createBookingSchema.safeParse({}).success).toBe(false);
    expect(
      createBookingSchema.safeParse({ ...valid, customer: { name: 'A', email: 'x' } }).success,
    ).toBe(false);
    expect(createBookingSchema.safeParse({ ...valid, startsAt: '2026-12-17 09:00' }).success).toBe(
      false,
    );
  });
  it('rejects SQL in identifiers', () => {
    expect(
      slotsQuerySchema.safeParse({ serviceId: "1' or '1'='1", date: '2026-12-17' }).success,
    ).toBe(false);
  });
});
