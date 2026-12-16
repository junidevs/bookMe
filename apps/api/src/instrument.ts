import * as Sentry from '@sentry/nestjs';

/** Sentry starts only with a DSN, and never sends personal data or request bodies. */
export function initSentry(dsn: string | undefined, environment: string): void {
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment,
    // Sentry 11: collect nothing personal, no bodies, cookies, headers or query strings.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    },
    tracesSampleRate: 0,
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies;
        delete event.request.data;
        delete event.request.query_string;
        if (event.request.headers) {
          event.request.headers = { 'user-agent': event.request.headers['user-agent'] ?? '' };
        }
      }
      delete event.user;
      return event;
    },
  });
}
