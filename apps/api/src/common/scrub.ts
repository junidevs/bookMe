/**
 * What of an unexpected error may go to the logs and to Sentry. A Postgres error carries the
 * failing row in `detail` ("Failing row contains (…, Ola, ola@example.com, …)") and the query's
 * values in other fields, so only its code, name and message are kept. Other errors keep their
 * name, message and stack.
 */
export function scrubError(error: unknown): Error {
  if (typeof error === 'object' && error !== null) {
    const e = error as { name?: unknown; message?: unknown; code?: unknown; stack?: unknown };
    const name = typeof e.name === 'string' ? e.name : 'Error';
    const message = typeof e.message === 'string' ? e.message : 'unknown error';
    const safe = new Error(
      name === 'PostgresError' && typeof e.code === 'string' ? `${e.code}: ${message}` : message,
    );
    safe.name = name;
    if (typeof e.stack === 'string')
      safe.stack = `${name}: ${safe.message}\n${e.stack.split('\n').slice(1).join('\n')}`;
    return safe;
  }
  return new Error(typeof error === 'string' ? error : 'unknown error');
}
