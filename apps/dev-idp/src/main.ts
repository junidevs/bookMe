import { createServer } from 'node:http';
import { assertLocal, createIdp } from './idp.ts';

const env = process.env;
const issuer = env['IDP_ISSUER'] ?? 'http://localhost:4000/idp';
const secret = env['IDP_CLIENT_SECRET'];
if (!secret || secret.length < 16)
  throw new Error('IDP_CLIENT_SECRET must have at least 16 characters');
assertLocal(issuer, env['BOOKME_ENV']);

const handler = createIdp({
  issuer,
  clientId: env['IDP_CLIENT_ID'] ?? 'bookme-panel',
  clientSecret: secret,
  redirectUris: (env['IDP_REDIRECT_URIS'] ?? 'http://localhost:8080/api/auth/callback')
    .split(',')
    .map((uri) => uri.trim())
    .filter(Boolean),
});
const port = Number(env['PORT'] ?? 4000);
const server = createServer(handler).listen(port, env['HOST'] ?? '0.0.0.0', () => {
  console.log(`dev-idp: ${issuer} (listening on ${port}); account "anna", any password`);
});
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
