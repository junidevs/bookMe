import { beforeAll, describe, expect, it } from 'vitest';
import { defineElements, tokenDeclarations } from '../src/index.ts';

beforeAll(() => {
  defineElements();
  const style = document.createElement('style');
  style.textContent = `.host { ${tokenDeclarations} }`;
  document.head.append(style);
});

function host(css = ''): HTMLElement {
  const el = document.createElement('div');
  el.className = 'host';
  el.style.cssText = css;
  document.body.append(el);
  return el;
}

async function button(parent: HTMLElement, variant = 'primary'): Promise<HTMLButtonElement> {
  const b = document.createElement('bookme-button');
  b.setAttribute('variant', variant);
  b.textContent = 'Dalej';
  parent.append(b);
  await b.updateComplete;
  return b.shadowRoot!.querySelector('button')!;
}

describe('design system', () => {
  it('draws the primary button in the accent colour, 60 px high', async () => {
    const inner = await button(host());
    const style = getComputedStyle(inner);
    expect(style.backgroundColor).toBe('rgb(14, 79, 74)');
    expect(style.color).toBe('rgb(255, 255, 255)');
    expect(inner.getBoundingClientRect().height).toBe(60);
  });

  it('follows dark mode through light-dark()', async () => {
    const inner = await button(host('color-scheme: dark'));
    expect(getComputedStyle(inner).backgroundColor).toBe('rgb(143, 209, 198)');
  });

  it('takes the accent and radius of a foreign page', async () => {
    const inner = await button(host('--bookme-accent: rgb(200, 0, 90); --bookme-radius: 4px'));
    const style = getComputedStyle(inner);
    expect(style.backgroundColor).toBe('rgb(200, 0, 90)');
    expect(style.borderTopLeftRadius).toBe('4px');
  });

  it('marks selected tiles for assistive technology', async () => {
    const tile = document.createElement('bookme-tile');
    tile.textContent = 'Strzyżenie';
    tile.selected = true;
    host().append(tile);
    await tile.updateComplete;
    expect(tile.shadowRoot!.querySelector('button')!.getAttribute('aria-pressed')).toBe('true');
    const icon = tile.shadowRoot!.querySelector('bookme-icon')!;
    await icon.updateComplete;
    // The icon of a selected tile is drawn in the text-on-accent colour, not the text colour.
    expect(getComputedStyle(icon.shadowRoot!.querySelector('svg')!).stroke).toBe(
      'rgb(255, 255, 255)',
    );
  });

  it('labels stars', async () => {
    const stars = document.createElement('bookme-stars');
    stars.rating = 4;
    stars.label = '4 na 5 gwiazdek';
    host().append(stars);
    await stars.updateComplete;
    expect(stars.shadowRoot!.querySelectorAll('path.on')).toHaveLength(4);
    expect(stars.shadowRoot!.querySelector('[role=img]')!.getAttribute('aria-label')).toBe(
      '4 na 5 gwiazdek',
    );
  });

  it('a slot chip reports whether it is chosen, and follows a change', async () => {
    const chip = document.createElement('bookme-chip');
    chip.textContent = 'czw 9:00';
    host().append(chip);
    await chip.updateComplete;
    const inner = chip.shadowRoot!.querySelector('button')!;
    expect(inner.getAttribute('aria-pressed')).toBe('false');
    chip.selected = true;
    await chip.updateComplete;
    expect(inner.getAttribute('aria-pressed')).toBe('true');
    expect(chip.hasAttribute('selected')).toBe(true);
    expect(getComputedStyle(inner).backgroundColor).toBe('rgb(14, 79, 74)');
  });

  it('a field keeps its input in the page and shows an error only when there is one', async () => {
    const field = document.createElement('bookme-field');
    const input = document.createElement('input');
    input.name = 'email';
    field.append(input);
    const form = document.createElement('form');
    form.append(field);
    host().append(form);
    await field.updateComplete;
    // Light DOM: the form, labels and autofill see the input.
    expect(new FormData(form).has('email')).toBe(true);
    expect(field.shadowRoot!.querySelector('[part=error]')).toBeNull();
    field.error = 'Wpisz poprawny adres e-mail.';
    await field.updateComplete;
    expect(field.shadowRoot!.querySelector('[part=error]')!.textContent).toBe(
      'Wpisz poprawny adres e-mail.',
    );
  });
});
