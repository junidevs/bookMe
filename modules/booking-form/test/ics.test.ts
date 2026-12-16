import { describe, expect, it } from 'vitest';
import { icsFile } from '../src/ics.ts';

describe('icsFile', () => {
  const file = icsFile(
    {
      uid: 'b1',
      title: 'Strzyżenie; mycie, \\ suszenie\nz modelowaniem',
      location: 'fala',
      startsAt: '2026-12-17T09:00:00.000Z',
      endsAt: '2026-12-17T09:45:00.000Z',
    },
    new Date('2026-12-16T12:34:56.789Z'),
  );
  const lines = file.split('\r\n');

  it('is one event with CRLF line ends, as RFC 5545 asks', () => {
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(1);
    expect(file.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(file.replaceAll('\r\n', '')).not.toContain('\n');
  });

  it('writes times in UTC without separators and milliseconds', () => {
    expect(lines).toContain('DTSTART:20261217T090000Z');
    expect(lines).toContain('DTEND:20261217T094500Z');
    expect(lines).toContain('DTSTAMP:20261216T123456Z');
    expect(lines).toContain('UID:b1@bookme');
  });

  it('escapes text, so a name cannot add its own fields', () => {
    expect(lines).toContain(String.raw`SUMMARY:Strzyżenie\; mycie\, \\ suszenie\nz modelowaniem`);
    expect(lines.filter((l) => l.startsWith('SUMMARY:'))).toHaveLength(1);
  });
});
