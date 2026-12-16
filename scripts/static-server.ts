/**
 * A tiny static server for development and tests, built-in modules only.
 *
 *   node scripts/static-server.ts --port 8090 --mfe          modules at /mfe/
 *   node scripts/static-server.ts --port 8081 --root examples/embed
 *   node scripts/static-server.ts --port 3101 --root apps/panel/.output/public --prefix /panel/
 *
 * `--mfe` collects every built module (modules/<name>/dist/mfe and packages/ui/dist/mfe).
 * Modules get CORS, so foreign pages can load them with `crossorigin`.
 */
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const repo = fileURLToPath(new URL('..', import.meta.url));

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

/** Folders that hold /mfe/<name>/... */
function moduleRoots(): string[] {
  const roots = [join(repo, 'packages', 'ui', 'dist', 'mfe')];
  for (const name of readdirSync(join(repo, 'modules')))
    roots.push(join(repo, 'modules', name, 'dist', 'mfe'));
  return roots.filter((r) => existsSync(r));
}

/** Resolves a URL path inside a root, refusing anything that climbs out of it. */
export function safeJoin(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    // A malformed escape (`%E0`) is a 404, not an exception that stops the server.
    return null;
  }
  if (decoded.includes('\0')) return null;
  const full = resolve(root, `.${normalize(`/${decoded}`)}`);
  return full === resolve(root) || full.startsWith(resolve(root) + sep) ? full : null;
}

function main(): void {
  const { values } = parseArgs({
    options: {
      port: { type: 'string', default: '8090' },
      root: { type: 'string' },
      mfe: { type: 'boolean', default: false },
      /** Origin of bookMe for the example page, when it is not http://localhost:8080. */
      origin: { type: 'string' },
      /** URL prefix of --root, e.g. /panel/ for the panel. */
      prefix: { type: 'string', default: '/' },
      /** Development: modules are rebuilt under the same version, so never cache them. */
      'no-cache': { type: 'boolean', default: false },
    },
  });

  const server = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0] ?? '/';
    const headers: Record<string, string> = {
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
    };
    let file: string | null = null;
    if (values.mfe && path.startsWith('/mfe/')) {
      headers['access-control-allow-origin'] = '*';
      headers['cross-origin-resource-policy'] = 'cross-origin';
      for (const root of moduleRoots()) {
        const candidate = safeJoin(root, path.slice('/mfe/'.length));
        if (candidate && existsSync(candidate) && statSync(candidate).isFile()) {
          file = candidate;
          break;
        }
      }
      headers['cache-control'] =
        values['no-cache'] || path.endsWith('manifest.json') || path.endsWith('/loader.js')
          ? 'no-cache'
          : 'public, max-age=31536000, immutable';
    } else if (values.root && `${path}/` === values.prefix) {
      res.writeHead(308, { ...headers, location: values.prefix }).end();
      return;
    } else if (values.root && path.startsWith(values.prefix)) {
      const root = resolve(repo, values.root);
      const local = path.slice(values.prefix.length - 1);
      const candidate = safeJoin(root, local.endsWith('/') ? `${local}index.html` : local);
      if (candidate && existsSync(candidate) && statSync(candidate).isFile()) file = candidate;
      headers['cache-control'] = 'no-cache';
    }
    if (!file) {
      res.writeHead(404, { ...headers, 'content-type': 'text/plain' }).end('not found');
      return;
    }
    const type = types[extname(file)] ?? 'application/octet-stream';
    if (values.origin && extname(file) === '.html') {
      const html = readFileSync(file, 'utf8').replaceAll('http://localhost:8080', values.origin);
      res.writeHead(200, { ...headers, 'content-type': type }).end(html);
      return;
    }
    res.writeHead(200, { ...headers, 'content-type': type });
    createReadStream(file).pipe(res);
  });

  server.listen(Number(values.port), '127.0.0.1', () => {
    console.log(
      `static: http://localhost:${values.port}/ ${values.mfe ? '(modules at /mfe/)' : values.root}`,
    );
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
