import { LitElement, css, html } from 'lit';
import { base } from './styles.ts';

/** `<bookme-chip>czw 9:00</bookme-chip>`: a slot pill. */
export class BookmeChip extends LitElement {
  static override shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static override properties = { selected: { type: Boolean, reflect: true } };
  declare selected: boolean;

  constructor() {
    super();
    this.selected = false;
  }

  static override styles = [
    base,
    css`
      :host {
        display: inline-block;
      }
      button {
        min-height: 40px;
        min-width: 88px;
        padding: 0 16px;
        border: 1px solid var(--bm-field, #6e8784);
        border-radius: var(--bm-radius-pill, 999px);
        background: var(--bm-page, #ffffff);
        font-size: 0.875rem;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        transition: background-color 0.15s ease;
      }
      button:hover {
        background: var(--bm-tile, #e6efed);
      }
      :host([selected]) button {
        background: var(--bm-accent, #0e4f4a);
        border-color: var(--bm-accent, #0e4f4a);
        color: var(--bm-on-accent, #ffffff);
      }
    `,
  ];

  override render() {
    return html`<button
      part="button"
      type="button"
      aria-pressed=${this.selected ? 'true' : 'false'}
    >
      <slot></slot>
    </button>`;
  }
}
