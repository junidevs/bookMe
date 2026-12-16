# 0005. The API runs login through OpenID Connect

**Status:** accepted, 2026-12

**Context:** the owner logs in to the panel, and the application must not store passwords.

**Decision:** the API runs the authorization code flow with PKCE, `state` and `nonce` (`openid-client`). The browser only gets an `HttpOnly`, `SameSite=Lax` cookie, with the `__Host-` prefix on HTTPS. The database holds a hash of the session, and nobody stores OAuth tokens. The salon is bound to the account at the first login with a verified e-mail address; after that, `sub` is what counts. Locally the provider is `apps/dev-idp`, on AWS it is Cognito.

**Consequences:** changing the provider only means changing the `OIDC_*` variables. MFA and passkeys are configured at the provider (`docs/aws.md`).
