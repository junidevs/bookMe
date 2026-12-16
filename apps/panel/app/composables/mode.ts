export type Mode = 'system' | 'light' | 'dark';

const key = 'bookme.panel.mode';
const order: readonly Mode[] = ['system', 'light', 'dark'];

const isMode = (value: unknown): value is Mode => order.includes(value as Mode);

/**
 * Light, dark or the system's choice. Kept in localStorage and written to `<html data-mode>`;
 * the CSS picks colours with `light-dark()` through `color-scheme`, so nothing is inline.
 */
export function useMode() {
  const mode = useState<Mode>('mode', () => {
    const saved = localStorage.getItem(key);
    return isMode(saved) ? saved : 'system';
  });
  watchEffect(() => {
    if (mode.value === 'system') delete document.documentElement.dataset['mode'];
    else document.documentElement.dataset['mode'] = mode.value;
    localStorage.setItem(key, mode.value);
  });
  const next = (): void => {
    mode.value = order[(order.indexOf(mode.value) + 1) % order.length] ?? 'system';
  };
  return { mode, next };
}
