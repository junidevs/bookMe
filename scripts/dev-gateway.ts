/**
 * Development stand-in for the ingress on :8080, built-in modules only. Same paths as the
 * cluster: /api and /healthz to the API, /mfe to the modules, /idp to dev-idp, /panel to the
 * panel and everything else to the page.
 */
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { fileURLToPath } from 'node:url';

export interface Route {
  prefix: string;
  target: string;
}

export const defaultRoutes: Route[] = [
  { prefix: '/api/', target: 'http://127.0.0.1:3100' },
  { prefix: '/mfe/', target: 'http://127.0.0.1:3103' },
  { prefix: '/idp', target: 'http://127.0.0.1:3104' },
  { prefix: '/panel', target: 'http://127.0.0.1:3101' },
  // nuxt dev serves its error badge from the root.
  { prefix: '/__nuxt_dev__/', target: 'http://127.0.0.1:3101' },
  { prefix: '/', target: 'http://127.0.0.1:3102' },
];

export function pick(routes: readonly Route[], path: string): Route | undefined {
  return routes.find((r) => path === r.prefix.replace(/\/$/, '') || path.startsWith(r.prefix));
}

export function gateway(routes: readonly Route[] = defaultRoutes) {
  return (req: IncomingMessage, res: ServerResponse): void => {
    const route = pick(routes, (req.url ?? '/').split('?')[0] ?? '/');
    if (!route) {
      res.writeHead(404).end();
      return;
    }
    const target = new URL(route.target);
    const upstream = request(
      {
        host: target.hostname,
        port: target.port,
        method: req.method,
        path: req.url,
        headers: {
          ...req.headers,
          // Like the ingress: the client is whoever connected to us; never trust its own header.
          'x-forwarded-for': req.socket.remoteAddress ?? '',
          'x-forwarded-proto': 'http',
          'x-forwarded-host': req.headers.host ?? '',
        },
      },
      (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      },
    );
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
      res.end(`${route.prefix} is not running yet`);
    });
    req.on('error', () => upstream.destroy());
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
  };
}

/** WebSocket upgrades (hot reload of next dev and nuxt dev) go to the same routes. */
export function upgrade(routes: readonly Route[] = defaultRoutes) {
  return (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    // A browser that goes away mid-handshake must not take the gateway down.
    socket.on('error', () => socket.destroy());
    const route = pick(routes, (req.url ?? '/').split('?')[0] ?? '/');
    if (!route) {
      socket.destroy();
      return;
    }
    const target = new URL(route.target);
    const upstream = request({
      host: target.hostname,
      port: target.port,
      method: req.method,
      path: req.url,
      headers: req.headers,
    });
    upstream.on('upgrade', (response, upstreamSocket, upstreamHead) => {
      const lines = [
        `HTTP/1.1 ${response.statusCode ?? 101} ${response.statusMessage ?? 'Switching Protocols'}`,
      ];
      for (let i = 0; i < response.rawHeaders.length; i += 2) {
        lines.push(`${response.rawHeaders[i]}: ${response.rawHeaders[i + 1]}`);
      }
      socket.write(`${lines.join('\r\n')}\r\n\r\n`);
      if (upstreamHead.length > 0) socket.write(upstreamHead);
      if (head.length > 0) upstreamSocket.write(head);
      upstreamSocket.pipe(socket).pipe(upstreamSocket);
      socket.on('close', () => upstreamSocket.destroy());
      upstreamSocket.on('error', () => socket.destroy());
      upstreamSocket.on('close', () => socket.destroy());
    });
    // The target refused the upgrade with a plain response (e.g. 403): pass it on and close.
    upstream.on('response', (response) => {
      socket.end(
        `HTTP/1.1 ${response.statusCode ?? 502} ${response.statusMessage ?? ''}\r\nconnection: close\r\n\r\n`,
      );
      response.resume();
    });
    upstream.on('error', () => socket.destroy());
    upstream.end();
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env['BOOKME_PORT'] ?? 8080);
  createServer(gateway())
    .on('upgrade', upgrade())
    .listen(port, '127.0.0.1', () => {
      console.log(`gateway: http://localhost:${port}/`);
    });
}
