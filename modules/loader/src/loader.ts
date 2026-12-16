/**
 * The one script a page needs:
 *
 *   <script type="module" src="https://…/mfe/loader/v1/loader.js" data-api="https://…"></script>
 *   <bookme-calendar business="fala" lang="pl"></bookme-calendar>
 *
 * It loads the design system once, then each module when its element comes near the screen.
 * A module runs only if its SHA-384 matches the manifest (Subresource Integrity). A failed module
 * shows "Try again" in its place and leaves the rest of the page alone.
 */
import { emit } from '@bookme/contracts';
import { toLang } from '@bookme/i18n';
import { renderFailure } from '@bookme/widget-kit';

export const modules: Readonly<Record<string, string>> = {
  'bookme-calendar': 'calendar',
  'bookme-booking-form': 'booking-form',
  'bookme-reviews': 'reviews',
};

interface Manifest {
  name: string;
  version: string;
  file: string;
  integrity: string;
}

export function isManifest(value: unknown): value is Manifest {
  if (typeof value !== 'object' || value === null) return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m['version'] === 'string' &&
    typeof m['file'] === 'string' &&
    /^[\w.-]+\/index\.js$/.test(m['file']) &&
    typeof m['integrity'] === 'string' &&
    // Any SRI algorithm the browser checks, so the build can move to another one.
    /^sha(256|384|512)-[A-Za-z0-9+/]+={0,2}$/.test(m['integrity'])
  );
}

export interface LoaderOptions {
  /** Base of the modules, e.g. https://…/mfe/. */
  base: URL;
  /** Origin of the API for widgets. */
  api: string;
  root?: Document;
}

const configKey = Symbol.for('bookme.config');

export function startLoader(options: LoaderOptions): { load(name: string): Promise<void> } {
  const doc = options.root ?? document;
  (doc as unknown as Record<symbol, unknown>)[configKey] = { api: options.api };
  const loading = new Map<string, Promise<void>>();
  let attempt = 0;

  function script(url: URL, integrity: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const el = doc.createElement('script');
      el.type = 'module';
      el.crossOrigin = 'anonymous';
      el.integrity = integrity;
      el.src = url.href;
      el.addEventListener('load', () => resolve());
      el.addEventListener('error', () => reject(new Error(`module failed: ${url.pathname}`)));
      doc.head.append(el);
    });
  }

  async function fetchModule(name: string): Promise<Manifest> {
    const manifestUrl = new URL(`${name}/v1/manifest.json`, options.base);
    const response = await fetch(manifestUrl, { cache: 'no-cache', credentials: 'omit' });
    if (!response.ok) throw new Error(`manifest ${name}: ${response.status}`);
    const manifest: unknown = await response.json();
    if (!isManifest(manifest)) throw new Error(`manifest ${name}: unexpected shape`);
    const url = new URL(manifest.file, manifestUrl);
    // A failed module URL stays failed in the browser's module map; a retry needs a new URL.
    if (attempt > 0) url.searchParams.set('retry', String(attempt));
    await script(url, manifest.integrity);
    return manifest;
  }

  function load(name: string): Promise<void> {
    let promise = loading.get(name);
    if (!promise) {
      const ui = name === 'ui' ? Promise.resolve() : load('ui');
      promise = ui.then(() => fetchModule(name)).then(() => undefined);
      promise.catch((error: unknown) => {
        loading.delete(name);
        emit('bookme:module-error', { module: name, error }, doc);
        for (const [tag, module] of Object.entries(modules)) {
          if (module !== name && name !== 'ui') continue;
          for (const element of doc.querySelectorAll<HTMLElement>(tag)) showFailure(element, tag);
        }
      });
      loading.set(name, promise);
    }
    return promise;
  }

  function showFailure(element: HTMLElement, tag: string): void {
    if (customElements.get(tag) || element.querySelector('[data-bookme-failure]')) return;
    element.dataset['state'] = 'error';
    renderFailure(element, toLang(element.getAttribute('lang') ?? doc.documentElement.lang), () => {
      attempt++;
      delete element.dataset['state'];
      void load(modules[tag] ?? '').catch(() => {});
    });
  }

  const watching = new WeakSet<Element>();
  const nearScreen =
    'IntersectionObserver' in globalThis
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              nearScreen?.unobserve(entry.target);
              void load(modules[entry.target.localName] ?? '').catch(() => {});
            }
          },
          { rootMargin: '600px 0px' },
        )
      : null;

  function watch(element: Element): void {
    const name = modules[element.localName];
    if (!name || watching.has(element) || customElements.get(element.localName)) return;
    watching.add(element);
    // `loading="eager"` asks for the module now, e.g. a form that is still hidden.
    if (!nearScreen || element.getAttribute('loading') === 'eager') {
      void load(name).catch(() => {});
    } else {
      nearScreen.observe(element);
    }
  }

  const selector = Object.keys(modules).join(',');
  function scan(node: ParentNode): void {
    if (node instanceof Element && node.matches(selector)) watch(node);
    for (const element of node.querySelectorAll(selector)) watch(element);
  }

  scan(doc);
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) if (node instanceof Element) scan(node);
    }
  }).observe(doc.documentElement, { childList: true, subtree: true });

  return { load };
}
