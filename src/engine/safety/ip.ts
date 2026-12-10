import ipaddr from 'ipaddr.js';

export type IpVerdict = { public: true; family: 4 | 6; address: string } | { public: false; reason: string };

const GLOBAL_UNICAST_V6 = ipaddr.parseCIDR('2000::/3');
const IPV4_COMPATIBLE_V6 = ipaddr.parseCIDR('::/96');

/**
 * Classify an IP literal. Only globally routable unicast addresses are "public".
 * Everything else (loopback, RFC1918, link-local incl. 169.254.169.254, CGNAT 100.64/10, 0.0.0.0/8,
 * broadcast, multicast, reserved/documentation/benchmarking ranges, unique-local / link-local / site-local
 * IPv6, and every IPv6 form that embeds an IPv4 address: IPv4-mapped, IPv4-compatible, NAT64, 6to4,
 * Teredo) is rejected. IPv6 must additionally sit inside 2000::/3, the only block IANA allocates for
 * global unicast, so unassigned space that ipaddr.js labels "unicast" (e.g. 4000::/3) is refused too.
 *
 * ipaddr.js parses the legacy IPv4 spellings ("2130706433", "0x7f.1", "017700000001", "127.1"), so those
 * are classified by their real value. (The WHATWG URL parser canonicalises them before we get here anyway.)
 */
export function classifyIp(input: string): IpVerdict {
  const raw = input.trim().replace(/^\[|\]$/g, '');
  if (!raw || !ipaddr.isValid(raw)) return { public: false, reason: 'not_an_ip' };
  let addr: ipaddr.IPv4 | ipaddr.IPv6;
  try { addr = ipaddr.parse(raw); } catch { return { public: false, reason: 'not_an_ip' }; }
  if (addr.kind() === 'ipv6') {
    const v6 = addr as ipaddr.IPv6;
    const r6 = v6.range();
    if (r6 === 'loopback' || r6 === 'unspecified') return { public: false, reason: `ipv6_${r6}` }; // clearer than "IPv4-compatible"
    if (v6.isIPv4MappedAddress()) return { public: false, reason: 'ipv4_mapped_ipv6' };
    if (v6.match(IPV4_COMPATIBLE_V6)) return { public: false, reason: 'ipv4_compatible_ipv6' };
    if (r6 !== 'unicast') return { public: false, reason: `ipv6_${r6}` };
    if (!v6.match(GLOBAL_UNICAST_V6)) return { public: false, reason: 'ipv6_not_global_unicast' };
    return { public: true, family: 6, address: v6.toNormalizedString() };
  }
  const range = addr.range();
  if (range !== 'unicast') return { public: false, reason: `ipv4_${range}` };
  return { public: true, family: 4, address: addr.toString() };
}

/** True when the string is an IPv4/IPv6 literal (brackets allowed, legacy IPv4 spellings included). */
export function isIpLiteral(host: string): boolean {
  return ipaddr.isValid(host.trim().replace(/^\[|\]$/g, ''));
}
