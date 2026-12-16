import { css } from 'lit';

/** Shared rules for every component: tokens come from the host, fonts are inherited. */
export const base = css`
  :host {
    font: inherit;
    color: var(--bm-text, light-dark(#0b2422, #eaf2f0));
    box-sizing: border-box;
  }
  *,
  *::before,
  *::after {
    box-sizing: inherit;
  }
  button {
    font: inherit;
    color: inherit;
    margin: 0;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  button:focus-visible {
    outline: none;
    box-shadow: var(--bm-focus, 0 0 0 3px #0e4f4a);
  }
  button:disabled {
    cursor: not-allowed;
  }
  @media (prefers-reduced-motion: reduce) {
    * {
      transition: none !important;
    }
  }
`;
