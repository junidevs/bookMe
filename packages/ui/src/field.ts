import { LitElement, css, html } from 'lit';
import { base } from './styles.ts';

/**
 * `<bookme-field label="Imię" error="…"><input …></bookme-field>`. The input stays in the light
 * DOM, so labels, forms and autofill work as usual; the field only draws it.
 */
export class BookmeField extends LitElement {
  static override properties = { error: { type: String } };
  declare error: string;

  constructor() {
    super();
    this.error = '';
  }

  static override styles = [
    base,
    css`
      :host {
        display: block;
      }
      ::slotted(label) {
        display: block;
        margin-bottom: 6px;
        font-weight: 600;
        font-size: 0.875rem;
      }
      ::slotted(input) {
        width: 100%;
        height: 52px;
        padding: 0 16px;
        border: 1px solid var(--bm-field, #6e8784);
        border-radius: var(--bm-radius-field, 14px);
        background: var(--bm-page, #ffffff);
        color: var(--bm-text, #0b2422);
        font: inherit;
      }
      ::slotted(input:focus-visible) {
        outline: none;
        box-shadow: var(--bm-focus, 0 0 0 3px #0e4f4a);
      }
      ::slotted(input[aria-invalid='true']) {
        border-color: var(--bm-error, #b3261e);
      }
      p {
        margin: 6px 0 0;
        color: var(--bm-error, #b3261e);
        font-size: 0.875rem;
        font-weight: 600;
      }
    `,
  ];

  override render() {
    return html`<slot name="label"></slot
      ><slot></slot>${this.error ? html`<p part="error">${this.error}</p>` : ''}`;
  }
}
