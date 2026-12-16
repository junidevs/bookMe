import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import * as client from 'openid-client';
import { SQL, type Sql } from '../database/database.ts';
import { ENV, type Env } from '../env.ts';
import { cookieName, parseCookies, serializeCookie } from './cookies.ts';
import { hashToken } from './sessions.service.ts';

export interface Claims {
  sub: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}

/** Only the panel may be a place to come back to after sign-in. */
export function safeReturnTo(value: unknown): string {
  return typeof value === 'string' &&
    /^\/panel\/[A-Za-z0-9\-_/?=&.%]*$/.test(value) &&
    !value.includes('//')
    ? value
    : '/panel/';
}

/**
 * OpenID Connect with PKCE, state and nonce. The flow secrets wait in the database under the hash
 * of a short-lived cookie; tokens from the provider are used once and never stored.
 */
@Injectable()
export class OidcService {
  private config: Promise<client.Configuration> | null = null;
  readonly flowCookie: string;
  private readonly secure: boolean;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(SQL) private readonly sql: Sql,
  ) {
    this.secure = new URL(env.PUBLIC_URL).protocol === 'https:';
    this.flowCookie = cookieName('bookme_flow', this.secure);
  }

  get redirectUri(): string {
    return new URL('/api/auth/callback', this.env.PUBLIC_URL).href;
  }

  private configuration(): Promise<client.Configuration> {
    if (!this.config) {
      const { OIDC_ISSUER: issuer, OIDC_INTERNAL_URL: internal } = this.env;
      const options: client.DiscoveryRequestOptions = { timeout: 5 };
      if (internal) {
        // The browser reaches the provider at the public issuer URL, the API at the internal one.
        const publicBase = issuer.replace(/\/$/, '');
        const internalBase = internal.replace(/\/$/, '');
        options[client.customFetch] = (url, init) =>
          fetch(
            url.startsWith(publicBase) ? internalBase + url.slice(publicBase.length) : url,
            init as RequestInit,
          );
      }
      if (new URL(issuer).protocol === 'http:') {
        if (this.env.NODE_ENV === 'production' && !/^http:\/\/localhost[:/]/.test(issuer)) {
          throw new Error('OIDC_ISSUER must use https outside localhost');
        }
        options.execute = [client.allowInsecureRequests];
      }
      this.config = client
        .discovery(
          new URL(issuer),
          this.env.OIDC_CLIENT_ID,
          {
            client_secret: this.env.OIDC_CLIENT_SECRET,
            // ID tokens signed with anything else are refused.
            id_token_signed_response_alg: this.env.OIDC_ID_TOKEN_ALG,
          },
          undefined,
          options,
        )
        .catch((error: unknown) => {
          this.config = null;
          throw error;
        });
    }
    return this.config;
  }

  async start(returnTo: string): Promise<{ url: string; setCookie: string }> {
    const config = await this.configuration();
    const flow = randomBytes(32).toString('base64url');
    const state = client.randomState();
    const nonce = client.randomNonce();
    const verifier = client.randomPKCECodeVerifier();
    await this.sql`
      insert into auth_flows (flow_hash, state, nonce, code_verifier, return_to, expires_at)
      values (${hashToken(flow, this.env.SESSION_HASH_ALGORITHM)}, ${state}, ${nonce}, ${verifier}, ${safeReturnTo(returnTo)},
              now() + interval '10 minutes')`;
    const url = client.buildAuthorizationUrl(config, {
      redirect_uri: this.redirectUri,
      scope: 'openid email profile',
      code_challenge: await client.calculatePKCECodeChallenge(verifier),
      code_challenge_method: 'S256',
      state,
      nonce,
    });
    return {
      url: url.href,
      setCookie: serializeCookie(this.flowCookie, flow, {
        secure: this.secure,
        maxAge: 600,
        path: this.secure ? '/' : '/api/auth',
      }),
    };
  }

  clearFlowCookie(): string {
    return serializeCookie(this.flowCookie, '', {
      secure: this.secure,
      maxAge: 0,
      path: this.secure ? '/' : '/api/auth',
    });
  }

  /** Finishes a sign-in. The flow can be used once. */
  async finish(
    cookieHeader: string | undefined,
    query: string,
  ): Promise<{ claims: Claims; returnTo: string }> {
    const flow = parseCookies(cookieHeader).get(this.flowCookie);
    if (!flow) throw new Error('no sign-in in progress');
    const [row] = await this.sql<
      { state: string; nonce: string; code_verifier: string; return_to: string }[]
    >`
      delete from auth_flows
      where flow_hash = ${hashToken(flow, this.env.SESSION_HASH_ALGORITHM)} and expires_at > now()
      returning state, nonce, code_verifier, return_to`;
    if (!row) throw new Error('sign-in expired');
    const config = await this.configuration();
    const callback = new URL(this.redirectUri);
    callback.search = query;
    const tokens = await client.authorizationCodeGrant(config, callback, {
      pkceCodeVerifier: row.code_verifier,
      expectedState: row.state,
      expectedNonce: row.nonce,
      idTokenExpected: true,
    });
    const claims = tokens.claims();
    if (!claims) throw new Error('no ID token');
    return {
      returnTo: row.return_to,
      claims: {
        sub: claims.sub,
        email: typeof claims['email'] === 'string' ? claims['email'].toLowerCase() : null,
        emailVerified: claims['email_verified'] === true,
        name: typeof claims['name'] === 'string' ? claims['name'] : null,
      },
    };
  }
}
