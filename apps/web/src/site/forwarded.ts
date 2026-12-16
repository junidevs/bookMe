/**
 * The page's server calls the API for its visitor: it passes on the visitor's address (set by the
 * ingress, which the API trusts as a proxy along with this server) and the request ID. Without the
 * address, every visitor would share the rate limit of this server.
 */
const requestIdPattern = /^[A-Za-z0-9-]{8,64}$/;

/** The request's correlation ID: the one the visitor's request came with, if valid, or a new one. */
export function requestIdOf(incoming: Headers): string {
  const given = incoming.get('x-request-id');
  return given && requestIdPattern.test(given) ? given : crypto.randomUUID();
}

export function forwardedHeaders(incoming: Headers): Record<string, string> {
  const forwarded: Record<string, string> = {};
  const address = incoming.get('x-forwarded-for');
  if (address) forwarded['x-forwarded-for'] = address;
  const requestId = incoming.get('x-request-id');
  if (requestId && requestIdPattern.test(requestId)) forwarded['x-request-id'] = requestId;
  return forwarded;
}
