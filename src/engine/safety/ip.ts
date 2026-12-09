import ipaddr from 'ipaddr.js';

export type IpVerdict = { public: true; family: 4 | 6; address: string } | { public: false; reason: string };

/**
 * Classify an IP literal. Only globally routable unicast addresses are "public".
 * Everything else (loopback, RFC1918, link-local incl. 169.254.169.254, CGNAT, 0.0.0.0/8, broadcast,
 * multicast, reserved, unique-local / link-local IPv6, and every IPv6 form that embeds an IPv4 address:
 * IPv4-mapped, NAT64, 6to4, Teredo) is rejected.
 */
export function classifyIp(input: string): IpVerdict {
  const raw = input.replace(/^\[|\]$/g, '');
  if (!ipaddr.isValid(raw)) return { public: false, reason: 'not_an_ip' };
  const addr = ipaddr.parse(raw);
  if (addr.kind() === 'ipv6') {
    const v6 = addr as ipaddr.IPv6;
    if (v6.isIPv4MappedAddress()) return { public: false, reason: 'ipv4_mapped_ipv6' };
    const range = v6.range();
    if (range !== 'unicast') return { public: false, reason: `ipv6_${range}` };
    return { public: true, family: 6, address: v6.toNormalizedString() };
  }
  const range = addr.range();
  if (range !== 'unicast') return { public: false, reason: `ipv4_${range}` };
  return { public: true, family: 4, address: addr.toString() };
}

/** True when the string is an IPv4/IPv6 literal (brackets allowed). */
export function isIpLiteral(host: string): boolean {
  return ipaddr.isValid(host.replace(/^\[|\]$/g, ''));
}
