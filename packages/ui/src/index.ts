import { BookmeButton } from './button.ts';
import { BookmeChip } from './chip.ts';
import { BookmeField } from './field.ts';
import { BookmeIcon } from './icon.ts';
import { BookmeStars } from './stars.ts';
import { BookmeTile } from './tile.ts';

export { BookmeButton, BookmeChip, BookmeField, BookmeIcon, BookmeStars, BookmeTile };
export * from './icons.ts';
export * from './tokens.ts';

export const elements = {
  'bookme-button': BookmeButton,
  'bookme-chip': BookmeChip,
  'bookme-field': BookmeField,
  'bookme-icon': BookmeIcon,
  'bookme-stars': BookmeStars,
  'bookme-tile': BookmeTile,
} as const;

/** Defines every element once per page, whoever loads the design system first. */
export function defineElements(registry: CustomElementRegistry = customElements): void {
  for (const [tag, element] of Object.entries(elements)) {
    if (!registry.get(tag)) registry.define(tag, element);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'bookme-button': BookmeButton;
    'bookme-chip': BookmeChip;
    'bookme-field': BookmeField;
    'bookme-icon': BookmeIcon;
    'bookme-stars': BookmeStars;
    'bookme-tile': BookmeTile;
  }
}
