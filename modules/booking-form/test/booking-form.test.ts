import '@angular/compiler';
import { setupWorker } from 'msw/browser';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { demoBusiness, emit, on, type Service } from '@bookme/contracts';
import { createMockApi } from '@bookme/contracts/mocks';
import { defineElements } from '@bookme/ui';
import '../src/main.ts';

const mock = createMockApi();
const worker = setupWorker(...mock.handlers);
const service = demoBusiness.services[0] as Service;

beforeAll(async () => {
  defineElements();
  await worker.start({ quiet: true });
});
afterEach(() => {
  document.body.replaceChildren();
  mock.reset();
  emit('bookme:slot-cleared', { business: 'fala' });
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

const inner = (el: HTMLElement) => el.shadowRoot ?? null;

async function nextSlot(): Promise<string> {
  const next = await (await fetch('/api/v1/businesses/fala/slots/next')).json();
  return next.services[0].slots[0].startsAt as string;
}

function mount(): HTMLElement {
  const el = document.createElement('bookme-booking-form');
  el.setAttribute('business', 'fala');
  el.setAttribute('lang', 'pl');
  document.body.append(el);
  return el;
}

function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('<bookme-booking-form>', () => {
  it('waits for a slot, then shows it with the price on the button', async () => {
    const el = mount();
    await until(() => inner(el)?.textContent?.includes('Najpierw wybierz termin'));
    const startsAt = await nextSlot();
    emit('bookme:slot-selected', {
      business: 'fala',
      service,
      startsAt,
      timeZone: 'Europe/Warsaw',
    });
    const summary = await until(() => inner(el)?.querySelector('[data-testid="summary"]'));
    expect(summary.textContent).toContain('Strzyżenie');
    expect(
      inner(el)?.querySelector('bookme-button')?.textContent?.replace(/\s+/g, ' ').trim(),
    ).toMatch(/^Zarezerwuj za 120\s?zł$/);
  });

  it('gets a slot selected before it loaded (replay)', async () => {
    const startsAt = await nextSlot();
    emit('bookme:slot-selected', {
      business: 'fala',
      service,
      startsAt,
      timeZone: 'Europe/Warsaw',
    });
    const el = mount();
    const summary = await until(() => inner(el)?.querySelector('[data-testid="summary"]'));
    expect(summary.textContent).toContain('120');
  });

  it('checks the fields, books once and confirms', async () => {
    const created: unknown[] = [];
    on('bookme:booking-created', (d) => created.push(d));
    const startsAt = await nextSlot();
    emit('bookme:slot-selected', {
      business: 'fala',
      service,
      startsAt,
      timeZone: 'Europe/Warsaw',
    });
    const el = mount();
    const root = await until(() => (inner(el)?.querySelector('form') ? inner(el) : null));
    const submit = root.querySelector('bookme-button') as HTMLElement;

    submit.click();
    await until(() => root.querySelector('#name-error'));
    expect(root.querySelector('#name')?.getAttribute('aria-invalid')).toBe('true');
    expect(root.querySelector('#email-error')?.textContent).toBe('Wpisz poprawny adres e-mail.');

    type(root.querySelector('#name')!, 'Ola');
    type(root.querySelector('#email')!, 'ola@example.com');
    submit.click();
    await until(() => root.textContent?.includes('Zarezerwowane. Fotel czeka.'));
    expect(mock.bookings).toHaveLength(1);
    expect(created).toHaveLength(1);
    expect(root.querySelector('bookme-button[variant=primary]')?.textContent).toContain(
      'Dodaj do kalendarza',
    );
  });

  it('"Dodaj do kalendarza" downloads the visit, "Umów kolejną" starts over', async () => {
    const startsAt = await nextSlot();
    emit('bookme:slot-selected', {
      business: 'fala',
      service,
      startsAt,
      timeZone: 'Europe/Warsaw',
    });
    const el = mount();
    const root = await until(() => (inner(el)?.querySelector('form') ? inner(el) : null));
    type(root.querySelector('#name')!, 'Ola');
    type(root.querySelector('#email')!, 'ola@example.com');
    (root.querySelector('bookme-button') as HTMLElement).click();
    await until(() => root.textContent?.includes('Zarezerwowane. Fotel czeka.'));

    const downloads: { href: string; download: string }[] = [];
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      downloads.push({ href: this.href, download: this.download });
    };
    try {
      (root.querySelector('bookme-button[variant=primary]') as HTMLElement).click();
    } finally {
      HTMLAnchorElement.prototype.click = click;
    }
    expect(downloads).toHaveLength(1);
    expect(downloads[0]?.download).toBe('wizyta.ics');
    const ics = await (await fetch(downloads[0]!.href)).text();
    expect(ics).toContain(`DTSTART:${startsAt.replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`);
    expect(ics).toContain('SUMMARY:Strzyżenie');

    const cleared: unknown[] = [];
    on('bookme:slot-cleared', (d) => cleared.push(d));
    const buttons = [...root.querySelectorAll('bookme-button')] as HTMLElement[];
    buttons.find((b) => b.textContent?.includes('Umów kolejną wizytę'))?.click();
    await until(() => !root.textContent?.includes('Zarezerwowane.'));
    expect(cleared).toEqual([{ business: 'fala' }]);
  });

  it('says so when someone took the slot first', async () => {
    const startsAt = await nextSlot();
    await fetch('/api/v1/businesses/fala/bookings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        serviceId: service.id,
        startsAt,
        customer: { name: 'X', email: 'x@example.com' },
      }),
    });
    emit('bookme:slot-selected', {
      business: 'fala',
      service,
      startsAt,
      timeZone: 'Europe/Warsaw',
    });
    const el = mount();
    const root = await until(() => (inner(el)?.querySelector('form') ? inner(el) : null));
    type(root.querySelector('#name')!, 'Ola');
    type(root.querySelector('#email')!, 'ola@example.com');
    (root.querySelector('bookme-button') as HTMLElement).click();
    const alert = await until(() => root.querySelector('[role=alert]'));
    expect(alert.textContent).toBe('Ktoś właśnie zajął ten termin. Wybierz inny.');
  });

  it('"Zmień termin" clears the slot for the calendar', async () => {
    const cleared: unknown[] = [];
    on('bookme:slot-cleared', (d) => cleared.push(d));
    emit('bookme:slot-selected', {
      business: 'fala',
      service,
      startsAt: await nextSlot(),
      timeZone: 'Europe/Warsaw',
    });
    const el = mount();
    const root = await until(() => (inner(el)?.querySelector('form') ? inner(el) : null));
    (root.querySelector('bookme-button[variant=quiet]') as HTMLElement).click();
    await until(() => cleared.length > 0);
    await until(() => inner(el)?.textContent?.includes('Najpierw wybierz termin'));
    expect(cleared).toEqual([{ business: 'fala' }]);
  });
});
