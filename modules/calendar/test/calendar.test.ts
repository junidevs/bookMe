import { setupWorker } from 'msw/browser';
import { http, HttpResponse } from 'msw/http';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  addDays,
  demoBusiness,
  emit,
  hoursOn,
  localDate,
  on,
  zonedToUtc,
  type BookingEventMap,
} from '@bookme/contracts';
import { createMockApi } from '@bookme/contracts/mocks';
import { defineElements } from '@bookme/ui';
import '../src/entry.tsx';

// The mock starts the day at midnight, so every slot of today is still free whenever the test runs.
// With the real clock a long service can have a single slot left in the afternoon.
const mock = createMockApi({
  now: () =>
    zonedToUtc(localDate(new Date(), demoBusiness.timeZone), '00:00', demoBusiness.timeZone),
});
const worker = setupWorker(...mock.handlers);

beforeAll(async () => {
  defineElements();
  await worker.start({ quiet: true });
});
afterEach(() => {
  worker.resetHandlers();
  document.body.replaceChildren();
  // Forget events kept for late modules, so one test's choice does not reach the next.
  (document as unknown as Record<symbol, Map<string, unknown> | undefined>)[
    Symbol.for('bookme.events.last')
  ]?.clear();
});
afterAll(() => worker.stop());

async function until<T>(read: () => T | null | undefined | false, timeout = 4000): Promise<T> {
  const end = Date.now() + timeout;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
}

function mount(lang = 'pl'): HTMLElement {
  const el = document.createElement('bookme-calendar');
  el.setAttribute('business', 'fala');
  el.setAttribute('lang', lang);
  document.body.append(el);
  return el;
}

const root = (el: HTMLElement) => el.shadowRoot!;
const selectedDay = (el: HTMLElement) =>
  root(el).querySelector<HTMLElement>('.day.selected')?.dataset['date'];
const hour = (el: HTMLElement) => root(el).querySelector('[data-testid="hour"]')?.textContent;

function record<K extends keyof BookingEventMap>(name: K): BookingEventMap[K][] {
  const seen: BookingEventMap[K][] = [];
  on(name, (d) => seen.push(d));
  return seen;
}

describe('<bookme-calendar>', () => {
  it('shows the services, seven days and the first free hour', async () => {
    const el = mount();
    await until(() => hour(el));
    const tiles = root(el).querySelectorAll('bookme-tile');
    expect([...tiles].map((t) => t.textContent?.trim())).toEqual([
      'Strzyżenie',
      'Koloryzacja',
      'Modelowanie',
    ]);
    expect(root(el).querySelectorAll('.day')).toHaveLength(7);
    expect(hour(el)).toMatch(/^\d{2}:\d{2}$/);
    expect(root(el).querySelector('.summary')?.textContent).toMatch(/^45 minut, 120\s?zł$/);
  });

  it('crosses out closed days', async () => {
    const el = mount();
    await until(() => hour(el));
    const closed = [...root(el).querySelectorAll<HTMLButtonElement>('.day.closed')];
    expect(closed.length).toBe(1);
    expect(closed[0]?.disabled).toBe(true);
  });

  it('announces every change of service and hour', async () => {
    const changes = record('bookme:choice-changed');
    const el = mount();
    await until(() => hour(el));
    (root(el).querySelectorAll('bookme-tile')[1] as HTMLElement).click();
    await until(() => changes.some((c) => c.service.icon === 'colouring' && c.startsAt));
    const colouring = changes.filter((c) => c.service.icon === 'colouring').at(-1)!;
    expect(colouring.business).toBe('fala');

    const slider = root(el).querySelector<HTMLInputElement>('input[type=range]')!;
    const before = hour(el);
    slider.value = '1';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    await until(() => hour(el) !== before);
    expect(changes.at(-1)?.startsAt).not.toBe(colouring.startsAt);
  });

  it('confirms the slot with "Dalej"', async () => {
    const selected = record('bookme:slot-selected');
    const el = mount();
    await until(() => hour(el));
    (root(el).querySelector('bookme-button') as HTMLElement).click();
    await until(() => selected.length > 0);
    expect(selected[0]).toMatchObject({ business: 'fala', timeZone: 'Europe/Warsaw' });
    expect(selected[0]?.service.id).toBe(demoBusiness.services[0].id);
  });

  it('puts a slot asked for by the page into the card', async () => {
    const el = mount();
    await until(() => hour(el));
    const next = await (await fetch('/api/v1/businesses/fala/slots/next')).json();
    const wanted = next.services[2].slots[2];
    emit('bookme:choice-requested', {
      business: 'fala',
      serviceId: demoBusiness.services[2].id,
      startsAt: wanted.startsAt,
    });
    const expected = new Intl.DateTimeFormat('pl-PL', {
      timeZone: 'Europe/Warsaw',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(wanted.startsAt));
    await until(() => hour(el) === expected);
    expect(root(el).querySelector('bookme-tile[selected]')?.textContent?.trim()).toBe(
      'Modelowanie',
    );
  });

  it('speaks English', async () => {
    const el = mount('en');
    await until(() => hour(el));
    expect(root(el).querySelector('bookme-tile')?.textContent?.trim()).toBe('Haircut');
    expect(root(el).querySelector('bookme-button')?.textContent?.trim()).toBe('Next');
  });

  it('shows "Spróbuj ponownie" when the API fails, and recovers', async () => {
    worker.use(
      http.get('*/api/v1/businesses/:slug', () =>
        HttpResponse.json({ error: 'internal' }, { status: 500 }),
      ),
    );
    const el = mount();
    const retry = await until(
      () => root(el).querySelector<HTMLButtonElement>('[data-bookme-failure] button'),
      8000,
    );
    expect(retry.textContent).toBe('Spróbuj ponownie');
    worker.resetHandlers();
    retry.click();
    await until(() => hour(el));
  });

  describe('a day without free slots', () => {
    const tz = demoBusiness.timeZone;
    const today = localDate(new Date(), tz);
    /** The n-th open day after today. */
    const openDay = (n: number): string => {
      let found = 0;
      for (let d = 1; d < 21; d++) {
        const day = addDays(today, d);
        if (hoursOn(demoBusiness.openingHours, day) && ++found === n) return day;
      }
      throw new Error('no open day');
    };
    const full = (days: readonly string[]) =>
      http.get('*/api/v1/businesses/:slug/slots', ({ request }) => {
        const date = new URL(request.url).searchParams.get('date') ?? '';
        if (!days.includes(date)) return undefined;
        return HttpResponse.json({
          date,
          timeZone: tz,
          serviceId: new URL(request.url).searchParams.get('serviceId'),
          slots: [],
        });
      });

    it('moves on to the first day with a free slot when the calendar picked the day', async () => {
      const target = openDay(2);
      const startsAt = zonedToUtc(target, '10:00', tz).toISOString();
      worker.use(
        full([today, openDay(1)]),
        http.get('*/api/v1/businesses/:slug/slots/next', () =>
          HttpResponse.json({
            timeZone: tz,
            services: demoBusiness.services.map((s) => ({
              serviceId: s.id,
              slots: [{ startsAt, endsAt: startsAt }],
            })),
          }),
        ),
      );
      const el = mount();
      await until(() => hour(el));
      expect(selectedDay(el)).toBe(target);
    });

    it('keeps a day the customer picked, even when it is full', async () => {
      const day = openDay(1);
      worker.use(full([day]));
      const el = mount();
      await until(() => hour(el) || root(el).querySelector('.time .muted')?.textContent);
      const button = await until(() =>
        root(el).querySelector<HTMLButtonElement>(`.day[data-date="${day}"]`),
      );
      button.click();
      await until(() => root(el).querySelector('.time .muted')?.textContent?.includes('wolnych'));
      expect(selectedDay(el)).toBe(day);
      expect(hour(el)).toBeUndefined();
    });
  });
});
