import { describe, expect, it } from 'vitest';
import { on } from '@bookme/contracts';
import { defineWidget } from '../src/index.ts';

async function until<T>(read: () => T | null | undefined | false, timeout = 2000): Promise<T> {
  const end = Date.now() + timeout;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 10));
  }
}

describe('defineWidget', () => {
  it('mounts in a shadow root with business and lang, and remounts on change', async () => {
    const seen: string[] = [];
    defineWidget({
      name: 'probe',
      tag: 'bookme-probe',
      version: '1.0.0',
      mount({ container, business, lang }) {
        seen.push(`${business}/${lang}`);
        container.textContent = business;
        return () => seen.push('unmount');
      },
    });
    const el = document.createElement('bookme-probe');
    el.setAttribute('business', 'fala');
    el.setAttribute('lang', 'en');
    document.body.append(el);
    await until(() => el.dataset['state'] === 'ready');
    expect(el.shadowRoot?.textContent).toBe('fala');
    el.setAttribute('lang', 'pl');
    await until(() => seen.includes('fala/pl'));
    expect(seen).toEqual(['fala/en', 'unmount', 'fala/pl']);
  });

  it('shows "Spróbuj ponownie" when mount throws, without breaking the page', async () => {
    const errors: string[] = [];
    on('bookme:module-error', (d) => errors.push(d.module));
    let attempts = 0;
    defineWidget({
      name: 'broken',
      tag: 'bookme-broken',
      version: '1.0.0',
      mount({ container }) {
        attempts++;
        if (attempts === 1) throw new Error('boom');
        container.textContent = 'recovered';
      },
    });
    const el = document.createElement('bookme-broken');
    el.setAttribute('business', 'fala');
    el.setAttribute('lang', 'pl');
    document.body.append(el);
    const retry = await until(() =>
      el.shadowRoot?.querySelector<HTMLButtonElement>('[data-bookme-failure] button'),
    );
    expect(retry.textContent).toBe('Spróbuj ponownie');
    expect(errors).toEqual(['broken']);
    retry.click();
    await until(() => el.shadowRoot?.textContent === 'recovered');
  });
});
