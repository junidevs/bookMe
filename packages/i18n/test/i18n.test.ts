import { describe, expect, it } from 'vitest';

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
import {
  countWord,
  formatDayRange,
  formatDuration,
  formatPrice,
  formatTime,
  formatWeekday,
  messages,
  t,
  toLang,
} from '../src/index.ts';

describe('i18n', () => {
  it('has the same keys in both languages', () => {
    expect(Object.keys(messages.en).toSorted()).toEqual(Object.keys(messages.pl).toSorted());
  });
  it('fills params', () => {
    expect(t('pl', 'card.title', { business: 'Studio Fala' })).toBe('Umów wizytę w Studio Fala');
    expect(plain(t('en', 'form.submit', { price: formatPrice(12000, 'PLN', 'en') }))).toBe(
      'Book for PLN 120',
    );
  });
  it('formats money, durations and times for the salon', () => {
    expect(plain(formatPrice(12000, 'PLN', 'pl'))).toBe('120 zł');
    expect(formatDuration(45, 'pl')).toBe('45 minut');
    expect(formatDuration(120, 'pl')).toBe('2 godziny');
    expect(formatDuration(30, 'en')).toBe('30 minutes');
    expect(formatTime('2026-12-17T09:30:00Z', 'Europe/Warsaw', 'pl')).toBe('10:30');
    expect(formatWeekday('2026-12-17', 'pl')).toBe('czw');
    expect(countWord(4, 'pl')).toBe('czterech');
  });
  it('describes opening days', () => {
    expect(formatDayRange([1, 2, 3, 4, 5, 6], 'pl')).toBe('Poniedziałek do soboty');
    expect(formatDayRange([1, 2, 3, 4, 5, 6], 'en')).toBe('Monday to Saturday');
  });
  it('falls back to Polish', () => {
    expect(toLang('en-US')).toBe('en');
    expect(toLang('de')).toBe('pl');
    expect(toLang(null)).toBe('pl');
  });
});
