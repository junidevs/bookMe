import { LitElement, css, html, svg } from 'lit';
import { iconPath, type IconName } from './icons.ts';
import { base } from './styles.ts';

/** `<bookme-icon name="haircut">`: decorative unless given a label. */
export class BookmeIcon extends LitElement {
  static override properties = {
    name: { type: String },
    label: { type: String },
    size: { type: Number },
  };
  declare name: IconName;
  declare label: string;
  declare size: number;

  constructor() {
    super();
    this.name = 'haircut';
    this.label = '';
    this.size = 24;
  }

  static override styles = [
    base,
    css`
      :host {
        display: inline-flex;
        line-height: 0;
        /* Takes the colour of what it sits in, e.g. a selected tile. */
        color: inherit;
      }
      svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.7;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    `,
  ];

  override render() {
    return html`<svg
      viewBox="0 0 24 24"
      width=${this.size}
      height=${this.size}
      role=${this.label ? 'img' : 'presentation'}
      aria-hidden=${this.label ? 'false' : 'true'}
      aria-label=${this.label || ''}
    >
      ${svg`<path d=${iconPath(this.name)}></path>`}
    </svg>`;
  }
}
