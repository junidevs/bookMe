import { generateKeyPairSync, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Provider, type Configuration } from 'oidc-provider';
import { toLang } from '@bookme/i18n';
import { accounts } from './accounts.ts';
import { loginPage } from './page.ts';

export interface IdpOptions {
  /** Public URL of the issuer, e.g. http://localhost:8080/idp. */
  issuer: string;
  clientId: string;
  clientSecret: string;
  redirectUris: string[];
}

/** Refuses anything but a local issuer: this server accepts any password. */
export function assertLocal(issuer: string, env: string | undefined): void {
  const host = new URL(issuer).hostname;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host) || env === 'production') {
    throw new Error(
      `dev-idp accepts any password and only runs on localhost; refusing issuer ${issuer}`,
    );
  }
}

async function readForm(req: IncomingMessage): Promise<URLSearchParams> {
  let body = '';
  for await (const chunk of req) {
    body += String(chunk);
    if (body.length > 4096) throw new Error('form too large');
  }
  return new URLSearchParams(body);
}

export function createIdp(
  options: IdpOptions,
): (req: IncomingMessage, res: ServerResponse) => void {
  const issuerUrl = new URL(options.issuer);
  const mount = issuerUrl.pathname.replace(/\/$/, '');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...privateKey.export({ format: 'jwk' }), use: 'sig', alg: 'RS256', kid: 'dev' };
  const formTargets = [...new Set(options.redirectUris.map((uri) => new URL(uri).origin))];

  const configuration: Configuration = {
    clients: [
      {
        client_id: options.clientId,
        client_secret: options.clientSecret,
        redirect_uris: options.redirectUris,
        response_types: ['code'],
        grant_types: ['authorization_code'],
        token_endpoint_auth_method: 'client_secret_basic',
      },
    ],
    jwks: { keys: [jwk] as never },
    cookies: { keys: [randomBytes(32).toString('base64url')] },
    pkce: { required: () => true },
    claims: { openid: ['sub'], email: ['email', 'email_verified'], profile: ['name'] },
    conformIdTokenClaims: false,
    features: { devInteractions: { enabled: false } },
    interactions: { url: (_ctx, pending) => `${mount}/interaction/${pending.uid}` },
    async findAccount(_ctx, sub) {
      const account = accounts[sub];
      if (!account) return undefined;
      return {
        accountId: sub,
        claims: () => ({ sub, name: account.name, email: account.email, email_verified: true }),
      };
    },
  };
  const provider = new Provider(options.issuer, configuration);
  provider.proxy = true;
  const handle = provider.callback();

  async function handleInteraction(
    req: IncomingMessage,
    res: ServerResponse,
    path: string,
  ): Promise<void> {
    const details = await provider.interactionDetails(req, res);
    const lang = toLang(String(details.params['ui_locales'] ?? 'pl'));
    const nonce = randomBytes(16).toString('base64');
    const render = (status: number, login: string, error: boolean): void => {
      res.writeHead(status, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-security-policy': `default-src 'none'; style-src 'nonce-${nonce}'; form-action 'self' ${formTargets.join(' ')}; frame-ancestors 'none'; base-uri 'none'`,
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
      });
      res.end(
        loginPage({
          lang,
          action: `${mount}/interaction/${details.uid}/login`,
          login,
          error,
          nonce,
        }),
      );
    };

    if (details.prompt.name === 'consent') {
      // bookMe is the only client and a first party: consent is implied.
      const grant = details.grantId
        ? ((await provider.Grant.find(details.grantId)) ?? new provider.Grant())
        : new provider.Grant({ accountId: details.session?.accountId, clientId: options.clientId });
      grant.addOIDCScope(String(details.params['scope'] ?? 'openid'));
      const grantId = await grant.save();
      await provider.interactionFinished(
        req,
        res,
        { consent: { grantId } },
        { mergeWithLastSubmission: true },
      );
      return;
    }

    if (req.method === 'POST' && path.endsWith('/login')) {
      const form = await readForm(req);
      const login = (form.get('login') ?? '').trim().toLowerCase();
      if (!accounts[login]) {
        render(401, login, true);
        return;
      }
      await provider.interactionFinished(
        req,
        res,
        { login: { accountId: login } },
        { mergeWithLastSubmission: false },
      );
      return;
    }
    render(200, 'anna', false);
  }

  return (req, res) => {
    const url = req.url ?? '/';
    if (url === '/healthz') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"status":"ok"}');
      return;
    }
    if (!url.startsWith(`${mount}/`) && url !== mount) {
      res.writeHead(404).end();
      return;
    }
    const path = url.slice(mount.length) || '/';
    if (path.startsWith('/interaction/')) {
      handleInteraction(req, res, path.split('?')[0] ?? path).catch((error: unknown) => {
        console.error('interaction failed', error instanceof Error ? error.message : error);
        if (!res.headersSent) res.writeHead(400, { 'content-type': 'text/plain' });
        res.end('Sign-in could not continue. Start again from the panel.');
      });
      return;
    }
    // Every URL the provider prints must be the public issuer, even when the API calls it
    // at its internal address.
    req.headers['x-forwarded-host'] = issuerUrl.host;
    req.headers['x-forwarded-proto'] = issuerUrl.protocol.replace(':', '');
    // oidc-provider finds its mount path by comparing originalUrl with url.
    Object.assign(req, { originalUrl: url, url: path });
    handle(req, res);
  };
}
