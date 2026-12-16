import { t, type Lang } from '@bookme/i18n';

const escape = (value: string): string => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export interface LoginPage {
  lang: Lang;
  action: string;
  login: string;
  error: boolean;
  nonce: string;
}

/** The local sign-in screen, in the colours of bookMe, light and dark. */
export function loginPage(page: LoginPage): string {
  const { lang } = page;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escape(t(lang, 'login.title'))}</title>
<style nonce="${page.nonce}">
  :root { color-scheme: light dark;
    --page: light-dark(#ffffff, #0b1c1a); --section: light-dark(#dfe9e6, #12302d);
    --text: light-dark(#0b2422, #eaf2f0); --muted: light-dark(#49615e, #a3b8b4);
    --accent: light-dark(#0e4f4a, #8fd1c6); --on-accent: light-dark(#ffffff, #0b2422);
    --field: light-dark(#6e8784, #7e9894); --error: light-dark(#b3261e, #ffb4ab); }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px;
    background: var(--section); color: var(--text);
    font: 400 16px/1.5 system-ui, -apple-system, 'Segoe UI', sans-serif; }
  main { width: min(100%, 420px); background: var(--page); border-radius: 26px; padding: 32px 30px;
    box-shadow: 0 24px 60px -12px rgba(5, 32, 30, 0.5); }
  h1 { font-size: 32px; line-height: 1.04; letter-spacing: -0.035em; font-weight: 700; margin: 0 0 24px; }
  label { display: block; font-weight: 600; margin: 16px 0 6px; }
  input { width: 100%; height: 52px; border: 1px solid var(--field); border-radius: 14px; padding: 0 16px;
    font: inherit; color: var(--text); background: var(--page); }
  input:focus-visible, button:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  button { width: 100%; height: 60px; margin-top: 24px; border: 0; border-radius: 999px; font: inherit;
    font-weight: 600; background: var(--accent); color: var(--on-accent); cursor: pointer; }
  p { color: var(--muted); margin: 16px 0 0; }
  .error { color: var(--error); font-weight: 600; }
</style>
</head>
<body>
<main>
  <h1>${escape(t(lang, 'login.title'))}</h1>
  ${page.error ? `<p class="error" role="alert">${escape(t(lang, 'login.failed'))}</p>` : ''}
  <form method="post" action="${escape(page.action)}">
    <label for="login">${escape(t(lang, 'login.user'))}</label>
    <input id="login" name="login" autocomplete="username" required value="${escape(page.login)}">
    <label for="password">${escape(t(lang, 'login.password'))}</label>
    <input id="password" name="password" type="password" autocomplete="current-password">
    <button type="submit">${escape(t(lang, 'login.submit'))}</button>
  </form>
  <p>${escape(t(lang, 'login.hint'))}</p>
</main>
</body>
</html>`;
}
