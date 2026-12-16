import { LitElement, css, html, nothing } from 'lit';
import { base } from './styles.ts';

/**
 * `<bookme-button variant="primary">`: a pill. The primary one is the next step: 60 px high,
 * full width, in the accent colour. Form-associated, so `type="submit"` submits its form.
 */
export class BookmeButton extends LitElement {
  static formAssociated = true;
  static override shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static override properties = {
    variant: { type: String, reflect: true },
    type: { type: String },
    disabled: { type: Boolean, reflect: true },
    busy: { type: Boolean, reflect: true },
    pressed: { type: String },
  };
  declare variant: 'primary' | 'secondary' | 'quiet';
  declare type: 'button' | 'submit';
  declare disabled: boolean;
  declare busy: boolean;
  declare pressed: string | null;
  readonly #internals: ElementInternals;

  constructor() {
    super();
    this.variant = 'secondary';
    this.type = 'button';
    this.disabled = false;
    this.busy = false;
    this.pressed = null;
    this.#internals = this.attachInternals();
  }

  static override styles = [
    base,
    css`
      :host {
        display: inline-block;
      }
      :host([variant='primary']) {
        display: block;
      }
      button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        min-height: 44px;
        padding: 0 20px;
        border-radius: var(--bm-radius-pill, 999px);
        border: 1px solid var(--bm-field, #6e8784);
        background: transparent;
        font-weight: 600;
        transition:
          background-color 0.15s ease,
          transform 0.15s ease;
      }
      button:active:not(:disabled) {
        transform: scale(0.98);
      }
      :host([variant='primary']) button {
        min-height: 60px;
        border-color: transparent;
        background: var(--bm-accent, #0e4f4a);
        color: var(--bm-on-accent, #ffffff);
        font-size: 1.0625rem;
      }
      :host([variant='quiet']) button {
        border-color: transparent;
        text-decoration: underline;
        text-underline-offset: 3px;
      }
      button:disabled {
        opacity: 0.55;
      }
    `,
  ];

  #click(): void {
    if (this.disabled || this.busy) return;
    if (this.type === 'submit') this.#internals.form?.requestSubmit();
  }

  override render() {
    return html`<button
      part="button"
      type="button"
      ?disabled=${this.disabled}
      aria-busy=${this.busy ? 'true' : 'false'}
      aria-pressed=${this.pressed ?? nothing}
      @click=${this.#click}
    >
      <slot></slot>
    </button>`;
  }
}
