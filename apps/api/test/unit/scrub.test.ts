import { describe, expect, it } from 'vitest';
import { scrubError } from '../../src/common/scrub.ts';

describe('scrubError', () => {
  it('keeps only the code and message of a Postgres error, never the failing row', () => {
    const error = Object.assign(
      new Error('new row for relation "bookings" violates check constraint'),
      {
        name: 'PostgresError',
        code: '23514',
        detail: 'Failing row contains (…, Ola, ola@example.com, …)',
        where: 'SQL statement',
        parameters: ['Ola', 'ola@example.com'],
      },
    );
    const safe = scrubError(error);
    const logged = JSON.stringify({ ...safe, message: safe.message, stack: safe.stack });
    expect(safe.message).toBe('23514: new row for relation "bookings" violates check constraint');
    expect(logged).not.toContain('ola@example.com');
    expect(logged).not.toContain('Ola,');
    expect(Object.keys(safe)).toEqual(['name']);
  });

  it('keeps name, message and stack of other errors', () => {
    const safe = scrubError(new TypeError('boom'));
    expect(safe.name).toBe('TypeError');
    expect(safe.message).toBe('boom');
    expect(safe.stack).toContain('scrub.test.ts');
  });
});
