import { setupWorker } from 'msw/browser';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMockApi } from '@bookme/contracts/mocks';
import { defineElements } from '@bookme/ui';
import '../src/entry.ts';

const worker = setupWorker(...createMockApi().handlers);
beforeAll(async () => {
  defineElements();
  await worker.start({ quiet: true });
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

describe('<bookme-reviews>', () => {
  it('lists every review with stars and the average', async () => {
    const el = document.createElement('bookme-reviews');
    el.setAttribute('business', 'fala');
    el.setAttribute('lang', 'pl');
    document.body.append(el);
    const items = await until(() => {
      const li = el.shadowRoot?.querySelectorAll('li');
      return li && li.length > 0 ? li : null;
    });
    expect(items).toHaveLength(4);
    expect(el.shadowRoot?.textContent).toContain('Kolor dokładnie taki, jak chciałam.');
    expect(el.shadowRoot?.querySelector('.summary')?.textContent).toContain(
      '4,5 na 5, z czterech opinii',
    );
    const stars = el.shadowRoot!.querySelector('li bookme-stars')!;
    expect(getComputedStyle(stars).color).toBe(getComputedStyle(el).color);
  });
});
