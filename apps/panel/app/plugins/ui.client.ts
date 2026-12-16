import { defineElements } from '@bookme/ui';
import { pageTokensCss } from '@bookme/ui/tokens';

/** Design system components and tokens, without inline styles (the CSP forbids them). */
export default defineNuxtPlugin(() => {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(pageTokensCss);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  defineElements();
});
