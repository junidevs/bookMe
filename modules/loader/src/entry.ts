import { startLoader } from './loader.ts';

const started = Symbol.for('bookme.loader');
const holder = document as unknown as Record<symbol, unknown>;

if (!holder[started]) {
  holder[started] = true;
  const self = new URL(import.meta.url);
  const tag = [...document.querySelectorAll<HTMLScriptElement>('script[src]')].find(
    (s) => s.src.split('?')[0] === self.href.split('?')[0],
  );
  // The loader lives at /mfe/loader/v1/loader.js; modules are next to it.
  const base = new URL('../../', self);
  startLoader({ base, api: tag?.dataset['api'] ?? self.origin });
}
