/**
 * Design tokens as CSS custom properties. They are set on a widget's `:host` and on our pages'
 * `:root`, and inherit into every shadow root below. A host page may override `--bookme-accent`
 * and `--bookme-radius`. Colours use `light-dark()`, so they follow the page's `color-scheme`.
 */
export const tokens = {
  page: ['#ffffff', '#0b1c1a'],
  section: ['#dfe9e6', '#12302d'],
  tile: ['#e6efed', '#1a3b37'],
  text: ['#0b2422', '#eaf2f0'],
  accent: ['#0e4f4a', '#8fd1c6'],
  onAccent: ['#ffffff', '#0b2422'],
  muted: ['#49615e', '#a3b8b4'],
  field: ['#6e8784', '#7e9894'],
  pin: ['#b04e1f', '#b04e1f'],
  error: ['#b3261e', '#ffb4ab'],
  success: ['#1b6b3a', '#86d9a5'],
} as const satisfies Record<string, readonly [string, string]>;

const kebab = (name: string): string => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** The declarations, without a selector. */
export const tokenDeclarations = [
  ...Object.entries(tokens).map(
    ([name, [light, dark]]) =>
      `--bm-${kebab(name)}: ${
        name === 'accent'
          ? `var(--bookme-accent, light-dark(${light}, ${dark}))`
          : `light-dark(${light}, ${dark})`
      };`,
  ),
  '--bm-radius-pill: var(--bookme-radius, 999px);',
  '--bm-radius-field: var(--bookme-radius, 14px);',
  '--bm-radius-tile: 16px;',
  '--bm-radius-card: 26px;',
  '--bm-shadow-card: 0 24px 60px -12px rgba(5, 32, 30, 0.5);',
  '--bm-focus: 0 0 0 3px var(--bm-page), 0 0 0 5px var(--bm-accent);',
].join('\n  ');

/** Tokens for a page (`:root`) with light and dark mode. */
export const pageTokensCss = `:root {\n  color-scheme: light dark;\n  ${tokenDeclarations}\n}`;
