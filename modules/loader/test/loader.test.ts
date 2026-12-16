import { setupWorker } from 'msw/browser';
import { http, HttpResponse } from 'msw/http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { on } from '@bookme/contracts';
import { isManifest, startLoader } from '../src/loader.ts';

async function sri(code: string, bits: 256 | 384 | 512): Promise<string> {
  const digest = await crypto.subtle.digest(`SHA-${bits}`, new TextEncoder().encode(code));
  return `sha${bits}-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
}
const sha384 = (code: string): Promise<string> => sri(code, 384);

const fetched: string[] = [];
const modules = new Map<string, { code: string; integrity?: string }>();
const element = (tag: string) =>
  `customElements.define('${tag}', class extends HTMLElement { connectedCallback() { this.dataset.ok = 'yes'; } });`;

const worker = setupWorker(
  http.get('*/mfe/:name/v1/manifest.json', async ({ params }) => {
    const name = String(params['name']);
    fetched.push(`manifest:${name}`);
    const mod = modules.get(name);
    if (!mod) return new HttpResponse(null, { status: 404 });
    return HttpResponse.json({
      name,
      version: '1.0.0',
      file: '1.0.0/index.js',
      integrity: mod.integrity ?? (await sha384(mod.code)),
    });
  }),
  http.get('*/mfe/:name/v1/1.0.0/index.js', ({ params }) => {
    const name = String(params['name']);
    fetched.push(`module:${name}`);
    return new HttpResponse(modules.get(name)?.code ?? '', {
      headers: { 'content-type': 'text/javascript' },
    });
  }),
);

async function until<T>(read: () => T | null | undefined | false, timeout = 4000): Promise<T> {
  const end = Date.now() + timeout;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
}

const errors: string[] = [];

beforeAll(async () => {
  await worker.start({ quiet: true });
  modules.set('ui', { code: 'window.__uiLoads = (window.__uiLoads ?? 0) + 1;' });
  on('bookme:module-error', (d) => errors.push(d.module));
  startLoader({ base: new URL('/mfe/', location.href), api: '' });
});
afterAll(() => worker.stop());

const manifestWith = (integrity: string) => ({
  name: 'x',
  version: '1.0.0',
  file: '1.0.0/index.js',
  integrity,
});

describe('loader', () => {
  it('loads a module whose checksum matches, after the design system', async () => {
    modules.set('reviews', { code: element('bookme-reviews') });
    const el = document.createElement('bookme-reviews');
    document.body.append(el);
    await until(() => el.dataset['ok'] === 'yes');
    expect(fetched.indexOf('manifest:ui')).toBeLessThan(fetched.indexOf('manifest:reviews'));
  });

  it('accepts SHA-256, SHA-384 and SHA-512 checksums, and nothing else', async () => {
    for (const bits of [256, 384, 512] as const) {
      expect(isManifest(manifestWith(await sri('a', bits)))).toBe(true);
    }
    expect(isManifest(manifestWith('md5-abc'))).toBe(false);
    expect(isManifest(manifestWith('sha384-not base64!'))).toBe(false);
  });

  it('refuses a module whose checksum does not match, shows "Spróbuj ponownie", and retries', async () => {
    modules.set('calendar', {
      code: element('bookme-calendar'),
      integrity: await sha384('something else'),
    });
    const el = document.createElement('bookme-calendar');
    el.setAttribute('lang', 'pl');
    document.body.append(el);
    const retry = await until(() =>
      el.querySelector<HTMLButtonElement>('[data-bookme-failure] button'),
    );
    expect(retry.textContent).toBe('Spróbuj ponownie');
    expect(customElements.get('bookme-calendar')).toBeUndefined();
    expect(errors).toContain('calendar');

    modules.set('calendar', { code: element('bookme-calendar') });
    retry.click();
    await until(() => el.dataset['ok'] === 'yes');
    expect(el.querySelector('[data-bookme-failure]')).toBeNull();
  });

  it('waits until an element comes near the screen', async () => {
    modules.set('booking-form', { code: element('bookme-booking-form') });
    const spacer = document.createElement('div');
    spacer.style.height = '5000px';
    const el = document.createElement('bookme-booking-form');
    document.body.append(spacer, el);
    await new Promise((r) => setTimeout(r, 300));
    expect(fetched).not.toContain('manifest:booking-form');
    el.scrollIntoView();
    await until(() => el.dataset['ok'] === 'yes');
  });

  it('loads the design system once per page', () => {
    expect((window as unknown as { __uiLoads: number }).__uiLoads).toBe(1);
    expect(fetched.filter((f) => f === 'module:ui')).toHaveLength(1);
  });
});
