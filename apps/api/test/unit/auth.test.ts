import { describe, expect, it } from 'vitest';
import { cookieName, parseCookies, serializeCookie } from '../../src/auth/cookies.ts';
import { safeReturnTo } from '../../src/auth/oidc.service.ts';
import { hashToken } from '../../src/auth/sessions.service.ts';

describe('cookies', () => {
  it('uses the __Host- prefix and Secure only over HTTPS', () => {
    expect(cookieName('bookme_session', true)).toBe('__Host-bookme_session');
    expect(cookieName('bookme_session', false)).toBe('bookme_session');
    const secure = serializeCookie('__Host-s', 'v', { secure: true, maxAge: 60 });
    expect(secure).toBe('__Host-s=v; Path=/; Max-Age=60; HttpOnly; SameSite=Lax; Secure');
    expect(serializeCookie('s', 'v', { secure: false, maxAge: 60 })).not.toContain('Secure');
  });

  it('reads the first cookie of a name', () => {
    const jar = parseCookies('a=1; b=2; a=3');
    expect(jar.get('a')).toBe('1');
    expect(jar.get('b')).toBe('2');
  });
});

describe('safeReturnTo', () => {
  it('allows only panel paths', () => {
    expect(safeReturnTo('/panel/?day=2026-12-17')).toBe('/panel/?day=2026-12-17');
    for (const bad of [
      'https://evil.example',
      '//evil.example',
      '/panel//evil',
      '/api/x',
      null,
      '/panel/\\x',
    ]) {
      expect(safeReturnTo(bad)).toBe('/panel/');
    }
  });
});

describe('session hash', () => {
  it('uses SHA-256 by default and the configured algorithm otherwise', () => {
    expect(hashToken('token')).toHaveLength(32);
    expect(hashToken('token', 'sha512')).toHaveLength(64);
    expect(hashToken('token', 'sha3-256').equals(hashToken('token'))).toBe(false);
  });
});
