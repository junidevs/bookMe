import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import type { Service } from '@bookme/contracts';
import { emit } from '@bookme/contracts';
import { requestChoice, stationOf } from './events.ts';
import { minutesIn } from './scene-loader.ts';

const service: Service = {
  id: '00000000-0000-4000-8000-000000000001',
  name: { pl: 'Strzyżenie', en: 'Haircut' },
  icon: 'haircut',
  durationMinutes: 45,
  priceMinor: 12000,
  currency: 'PLN',
};

/** A page without a DOM: a document that only dispatches events, and a card at a given place. */
class FakePage {
  events: string[] = [];
  scrolls: (ScrollIntoViewOptions | undefined)[] = [];
  cardTop = 0;
  reduce = false;
  readonly document = new EventTarget();

  install(): void {
    const card = {
      getBoundingClientRect: () => ({ top: this.cardTop }),
      scrollIntoView: (options?: ScrollIntoViewOptions) => {
        this.scrolls.push(options);
        // A smooth scroll that the browser drops: the card stays where it was.
        if (options?.behavior !== 'smooth') this.cardTop = 0;
      },
    };
    for (const name of ['bookme:slot-cleared', 'bookme:choice-requested'])
      this.document.addEventListener(name, () => this.events.push(name));
    Object.assign(this.document, {
      getElementById: (id: string) => (id === 'booking' ? card : null),
    });
    Object.assign(globalThis, {
      document: this.document,
      window: { innerHeight: 800 },
      matchMedia: () => ({ matches: this.reduce }),
    });
  }
}

let page: FakePage;

beforeEach(() => {
  page = new FakePage();
  page.install();
});

afterEach(() => {
  mock.timers.reset();
});

test('each of the first three services has its own station; any other uses the first', () => {
  const services = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  assert.deepEqual(
    ['a', 'b', 'c', 'd', 'unknown'].map((id) => stationOf(services, id)),
    [0, 1, 2, 0, 0],
  );
});

test('a request clears a confirmed slot of the same salon first, then asks the calendar', () => {
  emit('bookme:slot-selected', {
    business: 'fala',
    service,
    startsAt: '2026-12-17T09:00:00Z',
    timeZone: 'Europe/Warsaw',
  });
  requestChoice('fala', service.id, '2026-12-17T10:00:00Z');
  assert.deepEqual(page.events, ['bookme:slot-cleared', 'bookme:choice-requested']);
});

test('a confirmed slot of another salon stays', () => {
  emit('bookme:slot-selected', {
    business: 'other',
    service,
    startsAt: '2026-12-17T09:00:00Z',
    timeZone: 'Europe/Warsaw',
  });
  requestChoice('fala', service.id);
  assert.deepEqual(page.events, ['bookme:choice-requested']);
});

test('a card already in view does not scroll', () => {
  page.cardTop = 100;
  requestChoice('fala', service.id);
  assert.equal(page.scrolls.length, 0);
});

test('a card out of view scrolls smoothly, and jumps there if the browser drops the scroll', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  page.cardTop = -1200;
  requestChoice('fala', service.id);
  assert.deepEqual(page.scrolls, [{ behavior: 'smooth', block: 'start' }]);
  mock.timers.tick(800);
  assert.deepEqual(page.scrolls.at(-1), { block: 'start' });
  assert.equal(page.cardTop, 0);
});

test('with reduced motion the card jumps at once and nothing follows', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  page.reduce = true;
  page.cardTop = 2000;
  requestChoice('fala', service.id);
  mock.timers.tick(1000);
  assert.deepEqual(page.scrolls, [{ behavior: 'auto', block: 'start' }]);
});

test('the hour of the scene is in the salon time zone, summer time included', () => {
  assert.equal(minutesIn('2026-01-15T08:00:00Z', 'Europe/Warsaw'), 9 * 60);
  assert.equal(minutesIn('2026-07-15T08:00:00Z', 'Europe/Warsaw'), 10 * 60);
  assert.equal(minutesIn('2026-03-29T00:30:00Z', 'Europe/Warsaw'), 60 + 30);
  assert.equal(minutesIn('2026-03-29T01:30:00Z', 'Europe/Warsaw'), 3 * 60 + 30);
});
