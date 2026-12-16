import { NextResponse, type NextRequest } from 'next/server';
import { requestIdOf } from './site/forwarded.ts';

/** A fresh nonce and the security headers for every page. */
export function proxy(request: NextRequest): NextResponse {
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === 'development';
  const https =
    request.headers.get('x-forwarded-proto') === 'https' || request.nextUrl.protocol === 'https:';
  const mfe = process.env['MFE_URL']?.startsWith('https://')
    ? ` ${new URL(process.env['MFE_URL']).origin}`
    : '';
  // Errors go to Sentry only when it has a DSN; then the browser may send them there.
  const sentry = sentryOrigin(process.env['SENTRY_DSN']);
  const csp = [
    "default-src 'self'",
    // 'strict-dynamic' lets the loader add module scripts; their SRI hashes are checked anyway.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // next dev's overlay adds <style> without a nonce; a nonce would make 'unsafe-inline' ignored.
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${mfe}${sentry}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');

  // One correlation ID for the page and every API call its server makes (see site/data.ts).
  const requestId = requestIdOf(request.headers);
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('x-request-id', requestId);
  headers.set('content-security-policy', csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('content-security-policy', csp);
  response.headers.set('x-request-id', requestId);
  response.headers.set('x-content-type-options', 'nosniff');
  response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  response.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
  if (https)
    response.headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  return response;
}

function sentryOrigin(dsn: string | undefined): string {
  if (!dsn) return '';
  try {
    const url = new URL(dsn);
    return url.protocol === 'https:' ? ` ${url.origin}` : '';
  } catch {
    return '';
  }
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|salon/|favicon).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
