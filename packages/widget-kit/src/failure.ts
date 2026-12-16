import { t, type Lang } from '@bookme/i18n';

/**
 * The message shown where a module failed, with "Try again". Plain DOM, no design system, so it
 * works even when nothing else loaded.
 */
export function renderFailure(target: ParentNode, lang: Lang, retry: () => void): HTMLElement {
  const box = document.createElement('div');
  box.setAttribute('role', 'alert');
  box.dataset['bookmeFailure'] = '';
  box.style.cssText =
    'padding:16px;border-radius:14px;border:1px solid currentColor;display:grid;gap:12px;justify-items:start;font:inherit';
  const text = document.createElement('p');
  text.style.margin = '0';
  text.textContent = t(lang, 'module.failed');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = t(lang, 'module.retry');
  button.style.cssText =
    'font:inherit;font-weight:600;min-height:44px;padding:0 20px;border-radius:999px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer';
  button.addEventListener('click', () => {
    box.remove();
    retry();
  });
  box.append(text, button);
  target.append(box);
  return box;
}
