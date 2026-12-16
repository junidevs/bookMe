/**
 * Turns one `mount` function into a custom element with a shadow root, attributes `business`,
 * `lang` and `api`, the design tokens and an error boundary. The framework stays inside `mount`.
 */
import { createClient, emit, type ApiClient } from '@bookme/contracts';
import { toLang, type Lang } from '@bookme/i18n';
import { tokenDeclarations } from '@bookme/ui/tokens';
import { renderFailure } from './failure.ts';

export { renderFailure };

export interface WidgetContext {
  host: HTMLElement;
  root: ShadowRoot;
  /** Where the framework renders. */
  container: HTMLElement;
  business: string;
  lang: Lang;
  api: ApiClient;
  /** Reports an error that happened later, e.g. in an event handler: shows "Try again". */
  fail(error: unknown): void;
}

export type Unmount = () => void;

export interface WidgetDefinition {
  /** Module name, e.g. `calendar`. */
  name: string;
  /** Custom element, e.g. `bookme-calendar`. */
  tag: `bookme-${string}`;
  version: string;
  /** CSS of the widget, adopted into its shadow root. */
  styles?: string;
  mount(context: WidgetContext): Unmount | void | Promise<Unmount | void>;
}

const configKey = Symbol.for('bookme.config');

/** Origin of the API, set by the loader; a widget's `api` attribute wins. */
export function apiBase(host: HTMLElement): string {
  const fromAttribute = host.getAttribute('api');
  if (fromAttribute) return fromAttribute;
  const config = (document as unknown as Record<symbol, { api?: string } | undefined>)[configKey];
  return config?.api ?? '';
}

export const baseCss = `
:host {
  ${tokenDeclarations}
  display: block;
  font: inherit;
  color: var(--bm-text);
  text-align: start;
  -webkit-font-smoothing: antialiased;
}
:host([hidden]) { display: none; }
*, *::before, *::after { box-sizing: border-box; }
h1, h2, h3, p { margin: 0; }
button { font: inherit; color: inherit; }
:focus-visible { outline: none; box-shadow: var(--bm-focus); }
.visually-hidden {
  position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; }
}
`;

let baseSheet: CSSStyleSheet | null = null;
function sheet(css: string): CSSStyleSheet {
  const s = new CSSStyleSheet();
  s.replaceSync(css);
  return s;
}

export function defineWidget(definition: WidgetDefinition): void {
  if (customElements.get(definition.tag)) return;
  const own = definition.styles ? sheet(definition.styles) : null;

  class Widget extends HTMLElement {
    static observedAttributes = ['business', 'lang', 'api'];
    readonly #root: ShadowRoot;
    #unmount: Unmount | null = null;
    #generation = 0;

    constructor() {
      super();
      this.#root = this.attachShadow({ mode: 'open' });
      baseSheet ??= sheet(baseCss);
      this.#root.adoptedStyleSheets = own ? [baseSheet, own] : [baseSheet];
    }

    connectedCallback(): void {
      void this.#mount();
    }

    disconnectedCallback(): void {
      this.#generation++;
      this.#teardown();
    }

    attributeChangedCallback(_name: string, before: string | null, after: string | null): void {
      if (before !== after && this.isConnected) void this.#mount();
    }

    #teardown(): void {
      try {
        this.#unmount?.();
      } catch {
        // A widget that fails to clean up must not break the page.
      }
      this.#unmount = null;
      this.#root.replaceChildren();
    }

    #fail(error: unknown, lang: Lang): void {
      emit('bookme:module-error', { module: definition.name, version: definition.version, error });
      this.#teardown();
      this.dataset['state'] = 'error';
      renderFailure(this.#root, lang, () => void this.#mount());
    }

    async #mount(): Promise<void> {
      const generation = ++this.#generation;
      this.#teardown();
      const business = this.getAttribute('business');
      const lang = toLang(this.getAttribute('lang') ?? document.documentElement.lang);
      if (!business) return;
      const container = document.createElement('div');
      container.className = 'bookme-root';
      this.#root.append(container);
      this.dataset['state'] = 'mounting';
      try {
        const unmount = await definition.mount({
          host: this,
          root: this.#root,
          container,
          business,
          lang,
          api: createClient({ baseUrl: apiBase(this) }),
          fail: (error) => {
            if (generation === this.#generation) this.#fail(error, lang);
          },
        });
        if (generation !== this.#generation) {
          unmount?.();
          return;
        }
        this.#unmount = unmount ?? null;
        this.dataset['state'] = 'ready';
      } catch (error) {
        if (generation === this.#generation) this.#fail(error, lang);
      }
    }
  }

  customElements.define(definition.tag, Widget);
}
