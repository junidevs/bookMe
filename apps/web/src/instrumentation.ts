import type * as SentryModule from '@sentry/nextjs';

/**
 * Sentry on the page's server, only with SENTRY_DSN. Nothing personal: no headers, cookies,
 * query strings or bodies; a failed request is reported with its method and path only.
 */
let sentry: Promise<typeof SentryModule | null> | null = null;

function load(): Promise<typeof SentryModule | null> {
  const dsn = process.env['SENTRY_DSN'];
  if (!dsn || process.env['NEXT_RUNTIME'] !== 'nodejs') return Promise.resolve(null);
  sentry ??= import('@sentry/nextjs').then((s) => {
    s.init({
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
    return s;
  });
  return sentry;
}

export async function register(): Promise<void> {
  await load();
}

export async function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routerKind: string; routePath: string; routeType: string },
): Promise<void> {
  const s = await load();
  s?.captureRequestError(
    error,
    { path: request.path.split('?')[0] ?? '', method: request.method, headers: {} },
    context,
  );
}
