import { toLang, type Lang } from '@bookme/i18n';

const key = 'bookme.panel.lang';

/** The panel's language: the last choice, else the browser's. */
export function useLang() {
  const lang = useState<Lang>('lang', () =>
    toLang(localStorage.getItem(key) ?? navigator.language),
  );
  watchEffect(() => {
    document.documentElement.lang = lang.value;
    localStorage.setItem(key, lang.value);
  });
  return lang;
}
