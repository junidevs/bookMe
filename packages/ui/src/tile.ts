import { LitElement, css, html } from 'lit';
import type { IconName } from './icons.ts';
import { base } from './styles.ts';

/** `<bookme-tile icon="haircut" selected>Strzyżenie</bookme-tile>`: a service to choose. */
export class BookmeTile extends LitElement {
  static override shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static override properties = {
    icon: { type: String },
    selected: { type: Boolean, reflect: true },
  };
  declare icon: IconName;
  declare selected: boolean;

  constructor() {
    super();
    this.icon = 'haircut';
    this.selected = false;
  }

  static override styles = [
    base,
    css`
      :host {
        display: block;
      }
      button {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        align-items: flex-start;
        width: 100%;
        height: 92px;
        padding: 12px;
        border: 0;
        border-radius: var(--bm-radius-tile, 16px);
        background: var(--bm-tile, #e6efed);
        text-align: left;
        font-weight: 600;
        font-size: 0.8125rem;
        line-height: 1.2;
        transition:
          background-color 0.15s ease,
          color 0.15s ease;
      }
      :host([selected]) button {
        background: var(--bm-accent, #0e4f4a);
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
      <bookme-icon name=${this.icon}></bookme-icon>
      <span><slot></slot></span>
    </button>`;
  }
}
