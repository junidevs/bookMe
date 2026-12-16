import { LitElement, css, html, svg } from 'lit';
import { uiIcons } from './icons.ts';
import { base } from './styles.ts';

/** `<bookme-stars rating="4" label="4 na 5 gwiazdek">`: stars in the text colour. */
export class BookmeStars extends LitElement {
  static override properties = { rating: { type: Number }, label: { type: String } };
  declare rating: number;
  declare label: string;

  constructor() {
    super();
    this.rating = 0;
    this.label = '';
  }

  static override styles = [
    base,
    css`
      :host {
        display: inline-flex;
        gap: 2px;
        line-height: 0;
      }
      svg {
        stroke: currentColor;
        stroke-width: 1.5;
        stroke-linejoin: round;
      }
      .on {
        fill: currentColor;
      }
      .off {
        fill: none;
      }
    `,
  ];

  override render() {
    return html`<span role="img" aria-label=${this.label}>
      ${[1, 2, 3, 4, 5].map(
        (n) =>
          html`<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            ${svg`<path class=${n <= Math.round(this.rating) ? 'on' : 'off'} d=${uiIcons.star}></path>`}
          </svg>`,
      )}
    </span>`;
  }
}
