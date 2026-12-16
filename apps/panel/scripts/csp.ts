/**
 * Nuxt puts two scripts inline in index.html (the import map and `window.__NUXT__`). The panel's
 * CSP allows exactly those, by their SHA-256, and nothing else inline. Runs after `nuxt generate`
 * and writes `.output/csp.conf` for nginx.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

export function inlineScriptHashes(html: string): string[] {
  const hashes: string[] = [];
  for (const match of html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
    const [, attributes = '', body = ''] = match;
    // JSON data blocks are not executed and need no hash.
    if (/type="application\/json"/.test(attributes) || body.length === 0) continue;
    hashes.push(`'sha256-${createHash('sha256').update(body).digest('base64')}'`);
  }
  return hashes;
}

export function panelCsp(hashes: readonly string[]): string {
  return [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(' ')}`.trim(),
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

if (import.meta.main) {
  const output = new URL('../.output/', import.meta.url);
  const html = readFileSync(new URL('public/index.html', output), 'utf8');
  const csp = panelCsp(inlineScriptHashes(html));
  writeFileSync(
    new URL('csp.conf', output),
    `add_header Content-Security-Policy "${csp}" always;\n`,
  );
  console.log(`csp: ${csp}`);
}
