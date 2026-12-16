import type * as SentryModule from '@sentry/nextjs';

type Sentry = typeof SentryModule;

let loading: Promise<Sentry | null> | null = null;

/**
 * Sentry in the browser, only when the page was given a DSN (SENTRY_DSN on the server). Without
 * one, nothing is loaded. It collects nothing personal: no user, cookies, headers or bodies.
 */
export function loadSentry(): Promise<Sentry | null> {
  loading ??= (async () => {
    const dsn = document.documentElement.dataset['sentryDsn'];
    if (!dsn) return null;
    const sentry = await import('@sentry/nextjs');
    sentry.init({
      dsn,
      tracesSampleRate: 0,
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
      },
    });
    return sentry;
  })().catch(() => null);
  return loading;
}

/** Sends an error to Sentry when it is configured. */
export async function captureError(error: unknown, area: string): Promise<void> {
  const sentry = await loadSentry();
  sentry?.captureException(error, { tags: { area } });
}
