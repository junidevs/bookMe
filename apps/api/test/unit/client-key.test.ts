import { describe, expect, it } from 'vitest';
import { clientKey } from '../../src/common/client-key.ts';

describe('clientKey', () => {
  it('counts IPv4 addresses one by one, also when mapped into IPv6', () => {
    expect(clientKey('203.0.113.7')).toBe('ip:203.0.113.7');
    expect(clientKey('::ffff:203.0.113.7')).toBe('ip:203.0.113.7');
  });

  it('counts every address of one IPv6 /64 together', () => {
    const a = clientKey('2001:db8:aa:bb:1:2:3:4');
    expect(a).toBe('ip6:2001:db8:aa:bb::/64');
    expect(clientKey('2001:db8:aa:bb::9')).toBe(a);
    expect(clientKey('2001:0DB8:00aa:00bb:ffff::1')).toBe(a);
    expect(clientKey('2001:db8:aa:bc::1')).not.toBe(a);
  });

  it('handles short forms', () => {
    expect(clientKey('::1')).toBe('ip6:0:0:0:0::/64');
    expect(clientKey('2001:db8::')).toBe('ip6:2001:db8:0:0::/64');
    expect(clientKey('fe80::1%eth0')).toBe('ip6:fe80:0:0:0::/64');
  });
});
