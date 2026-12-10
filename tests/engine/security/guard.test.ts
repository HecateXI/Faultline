/**
 * Adversarial unit tests for the network guard (src/engine/safety). The attacker is either the person asking
 * for a scan (types a crafted address) or the scanned site (links, redirects, DNS it controls).
 * DNS is never real here: hostile answers come from an injected resolver.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NetworkGuard, MAX_CONCURRENT_LOOKUPS } from '@/engine/safety/guard';
import { assertPublicHost, classifyIp, isFixtureAllowed, normalizeTargetUrl, type HostLookup } from '@/engine/safety/url';
import { embedsForbiddenAddress, trapReason } from '@/engine/collect/urls';

const saved = { fixtures: process.env.SCANNER_ALLOW_LOCAL_FIXTURES, nodeEnv: process.env.NODE_ENV };
const env = process.env as Record<string, string | undefined>;
beforeEach(() => { delete env.SCANNER_ALLOW_LOCAL_FIXTURES; });
afterEach(() => {
  if (saved.fixtures === undefined) delete env.SCANNER_ALLOW_LOCAL_FIXTURES; else env.SCANNER_ALLOW_LOCAL_FIXTURES = saved.fixtures;
  env.NODE_ENV = saved.nodeEnv;
});

/** Resolver controlled by the attacker: answers per name, may change its answer, may never answer. */
function hostileDns(table: Record<string, string[] | string | ((n: number) => string[])>) {
  const calls: string[] = [];
  const counts = new Map<string, number>();
  const lookup: HostLookup = async (host) => {
    calls.push(host);
    const n = (counts.get(host) ?? 0) + 1;
    counts.set(host, n);
    const entry = table[host];
    if (entry === 'HANG') return new Promise(() => undefined);
    if (entry === undefined || typeof entry === 'string') throw Object.assign(new Error(`lookup ${host}`), { code: typeof entry === 'string' ? entry : 'ENOTFOUND' });
    const list = typeof entry === 'function' ? entry(n) : entry;
    return list.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
  };
  return { lookup, calls };
}

describe('scan requests with crafted addresses (attacker = the person asking for a scan)', () => {
  it.each([
    // IPv4 loopback / private in every spelling the WHATWG parser accepts
    'http://127.0.0.1/', 'http://127.1/', 'http://0x7f.1/', 'http://0x7f000001/', 'http://2130706433/', 'http://017700000001/',
    'http://0177.0.0.1/', 'http://127.000.000.001/', 'http://0/', 'http://0.0.0.0/', 'http://4294967295/',
    'http://10.0.0.1/', 'http://10.1/', 'http://172.16.0.1/', 'http://192.168.1.1/', 'http://100.64.0.1/',
    'http://169.254.169.254/latest/meta-data/', 'http://0xa9fea9fe/', 'http://2852039166/', // metadata in hex / decimal
    'http://100.100.100.200/', 'http://192.0.0.192/', 'http://198.18.0.1/', 'http://224.0.0.1/', 'http://240.0.0.1/',
    // Unicode / percent tricks the URL parser maps to the same address or name
    'http://①②⑦.0.0.1/', 'http://１２７.０.０.１/', 'http://127。0。0。1/', 'http://127%2E0%2E0%2E1/', 'http://%31%32%37.0.0.1/',
    'http://ⓛⓞⓒⓐⓛⓗⓞⓢⓣ/', 'http://LOCALHOST/', 'http://localhost./', 'http://127.0.0.1./', 'http://foo.localhost/',
    'http://METADATA.GOOGLE.INTERNAL./', 'http://instance-data/', 'http://localhost.localdomain/', 'http://printer.local/',
    // IPv6 literals and IPv4 embedded in IPv6
    'http://[::1]/', 'http://[::]/', 'http://[::ffff:127.0.0.1]/', 'http://[::ffff:7f00:1]/', 'http://[0:0:0:0:0:ffff:127.0.0.1]/',
    'http://[::127.0.0.1]/', 'http://[64:ff9b::a9fe:a9fe]/', 'http://[2002:a9fe:a9fe::1]/', 'http://[2001::1]/', 'http://[fe80::1]/',
    'http://[fc00::1]/', 'http://[fd12:3456::1]/', 'http://[fec0::1]/', 'http://[ff02::1]/',
    // userinfo confusion: the host is what comes after the LAST "@" before the path
    'http://example.com@127.0.0.1/', 'http://example.com:80@127.0.0.1/', 'http://user:pass@169.254.169.254/',
    'http://127.0.0.1#@example.com/', 'http://127.0.0.1?@example.com/',
    // other schemes and ports
    'file:///etc/passwd', 'gopher://example.com/', 'ftp://example.com/', 'javascript:alert(1)', 'data:text/html,hi',
    'https://example.com:22/', 'http://example.com:6379/', 'http://example.com:25/', 'http://example.com:0/', 'http://example.com:65536/',
  ])('refuses %s', (input) => {
    const r = normalizeTargetUrl(input);
    expect(r.ok, JSON.stringify(r)).toBe(false);
  });

  it('refuses inputs with control characters, spaces or backslashes rather than guessing', () => {
    for (const input of ['http://exa mple.com/', 'http://example.com\\@127.0.0.1/', 'http:\\\\127.0.0.1\\', 'http://exa\nmple.com/', 'http://example.com/a\tb', 'x'.repeat(3000)]) {
      expect(normalizeTargetUrl(input).ok, input).toBe(false);
    }
  });

  it('strips userinfo and fragments from accepted addresses (nothing is sent as credentials)', () => {
    expect(normalizeTargetUrl('https://admin:hunter2@example.com/a#x')).toEqual({ ok: true, url: 'https://example.com/a', hostname: 'example.com' });
  });

  it('IPv6 loopback and the unspecified address get a precise reason', () => {
    expect(classifyIp('::1')).toEqual({ public: false, reason: 'ipv6_loopback' });
    expect(classifyIp('::')).toEqual({ public: false, reason: 'ipv6_unspecified' });
  });
});

describe('local fixture allowance (SCANNER_ALLOW_LOCAL_FIXTURES)', () => {
  it('cannot be triggered unless the variable is exactly "true"', () => {
    for (const value of [undefined, '', '1', 'TRUE', 'True', 'yes', ' true', 'true ', 'on']) {
      if (value === undefined) delete env.SCANNER_ALLOW_LOCAL_FIXTURES; else env.SCANNER_ALLOW_LOCAL_FIXTURES = value;
      expect(isFixtureAllowed('127.0.0.1', 4101), String(value)).toBe(false);
      expect(normalizeTargetUrl('http://127.0.0.1:4101/').ok, String(value)).toBe(false);
    }
  });

  it('is ignored in production even when the variable leaked into the environment', async () => {
    env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
    env.NODE_ENV = 'production';
    expect(isFixtureAllowed('127.0.0.1', 4101)).toBe(false);
    expect(normalizeTargetUrl('http://127.0.0.1:4101/').ok).toBe(false);
    expect((await new NetworkGuard().checkUrl('http://127.0.0.1:4101/')).ok).toBe(false);
  });

  it('when enabled, covers only 127.0.0.1 / localhost on ports 4100-4199', async () => {
    env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
    expect(isFixtureAllowed('127.0.0.1', 4100)).toBe(true);
    expect(isFixtureAllowed('127.0.0.1', 4199)).toBe(true);
    expect(isFixtureAllowed('LOCALHOST.', '4150')).toBe(true);
    for (const [host, port] of [['127.0.0.1', 4099], ['127.0.0.1', 4200], ['127.0.0.1', 80], ['127.0.0.1', 5432], ['127.0.0.1', 3000],
      ['127.0.0.2', 4101], ['0.0.0.0', 4101], ['::1', 4101], ['[::1]', 4101], ['::ffff:127.0.0.1', 4101], ['10.0.0.1', 4101],
      ['localtest.me', 4101], ['127.0.0.1', 4101.5], ['127.0.0.1', '41a1'], ['127.0.0.1', null]] as const) {
      expect(isFixtureAllowed(host, port as number), `${host}:${port}`).toBe(false);
    }
    const g = new NetworkGuard({ lookup: hostileDns({ 'localtest.me': ['127.0.0.1'] }).lookup });
    expect((await g.checkUrl('http://127.0.0.1:4101/')).ok).toBe(true);
    expect((await g.checkUrl('http://127.0.0.1:4200/'))).toMatchObject({ ok: false, reason: 'port 4200 not allowed' });
    expect((await g.checkUrl('http://127.0.0.1:4099/'))).toMatchObject({ ok: false, reason: 'port 4099 not allowed' });
    expect((await g.checkUrl('http://127.0.0.1/'))).toMatchObject({ ok: false });
    expect((await g.checkUrl('http://[::1]:4101/'))).toMatchObject({ ok: false });
    expect((await g.checkUrl('http://0.0.0.0:4101/'))).toMatchObject({ ok: false });
    // A public-looking name that resolves to loopback is not a fixture, whatever its port.
    expect((await g.checkUrl('http://localtest.me:4101/'))).toMatchObject({ ok: false });
  });

  it('fixture hosts are pinned to 127.0.0.1 (localhost is never resolved, so it cannot become ::1 or anything else)', async () => {
    env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
    const dns = hostileDns({ localhost: ['10.0.0.1'] });
    const v = await new NetworkGuard({ lookup: dns.lookup }).checkUrl('http://localhost:4105/');
    expect(v).toMatchObject({ ok: true, addresses: ['127.0.0.1'] });
    expect(dns.calls).toEqual([]);
  });
});

describe('DNS answers controlled by the scanned site (attacker = the website)', () => {
  const table = {
    'public.example': ['93.184.216.34'],
    'loopback.example': ['127.0.0.1'],
    'metadata.example': ['169.254.169.254'],
    'mixed.example': ['93.184.216.34', '10.0.0.7'],
    'mixed6.example': ['2606:2800:220:1:248:1893:25c8:1946', 'fd00::1'],
    'mapped.example': ['::ffff:169.254.169.254'],
    'nat64.example': ['64:ff9b::a9fe:a9fe'],
    'sixtofour.example': ['2002:a00:1::1'],
    'linklocal6.example': ['fe80::1%eth0'],
    'zero.example': ['0.0.0.0'],
    'garbage.example': ['not-an-ip'],
    'empty.example': [],
    'kubernetes.default.svc': ['10.96.0.1'],
    '169.254.169.254.nip.io': ['169.254.169.254'],
    'rebind.example': (n: number) => (n === 1 ? ['93.184.216.34'] : ['127.0.0.1']),
    'slow.example': 'HANG',
    'nx.example': 'ENOTFOUND',
  };

  it.each([
    ['loopback.example', false], ['metadata.example', false], ['mixed.example', false], ['mixed6.example', false], ['mapped.example', false],
    ['nat64.example', false], ['sixtofour.example', false], ['linklocal6.example', false], ['zero.example', false], ['garbage.example', false],
    ['empty.example', false], ['kubernetes.default.svc', false], ['169.254.169.254.nip.io', false], ['public.example', true],
  ])('%s -> allowed=%s (every record must be public)', async (host, ok) => {
    const g = new NetworkGuard({ lookup: hostileDns(table).lookup });
    for (const scheme of ['http', 'https', 'ws', 'wss']) {
      const v = await g.checkUrl(`${scheme}://${host}/x`);
      expect(v.ok, `${scheme}://${host}`).toBe(ok);
      // Refusals are policy refusals; only "no records at all" is a DNS failure (unreachable, never allowed).
      if (!v.ok) expect(!!v.dnsFailure, host).toBe(host === 'empty.example');
    }
  });

  it('DNS rebinding: one answer per name for the whole scan, shared by every port and scheme', async () => {
    const dns = hostileDns(table);
    const g = new NetworkGuard({ lookup: dns.lookup });
    const first = await g.checkUrl('http://rebind.example/');
    const again = await g.checkUrl('https://rebind.example:8443/later');
    const ws = await g.checkUrl('wss://REBIND.EXAMPLE./socket');
    expect(dns.calls).toEqual(['rebind.example']);
    for (const v of [first, again, ws]) expect(v).toMatchObject({ ok: true, addresses: ['93.184.216.34'] });
    // A new scan (new guard) asks again and refuses the private answer it now gets.
    expect(await new NetworkGuard({ lookup: dns.lookup }).checkUrl('http://rebind.example/')).toMatchObject({ ok: false });
  });

  it('CONNECT-style host strings in odd spellings are classified by value, not by spelling', async () => {
    const g = new NetworkGuard({ lookup: hostileDns(table).lookup });
    for (const host of ['[::1]', '::1', '0x7f.1', '2130706433', '127.1', '017700000001', 'LOCALHOST.', '127.0.0.1.', '[::ffff:7f00:1]', '0', '169.254.169.254']) {
      for (const port of [80, 443]) expect((await g.checkHost(host, port)).ok, `${host}:${port}`).toBe(false);
    }
  });

  it('a name server that never answers cannot stall the scan: lookups time out and run at most 2 at a time', async () => {
    let active = 0; let peak = 0;
    const lookup: HostLookup = async (host) => {
      active++; peak = Math.max(peak, active);
      try {
        await new Promise((r) => setTimeout(r, host.startsWith('slow') ? 400 : 5));
        return [{ address: '93.184.216.34', family: 4 }];
      } finally { active--; }
    };
    const g = new NetworkGuard({ lookup, lookupTimeoutMs: 250 });
    const t0 = Date.now();
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => g.checkUrl(`https://slow${i}.example/`)));
    expect(Date.now() - t0).toBeLessThan(1500);
    expect(peak).toBeLessThanOrEqual(MAX_CONCURRENT_LOOKUPS);
    for (const r of results) expect(r).toMatchObject({ ok: false, dnsFailure: true, reason: 'dns_failure:ETIMEOUT' });
    // A never-answering lookup is reported as a DNS failure, never as "public".
    const hang = new NetworkGuard({ lookup: hostileDns(table).lookup, lookupTimeoutMs: 100 });
    expect(await hang.checkUrl('http://slow.example/')).toMatchObject({ ok: false, dnsFailure: true, reason: 'dns_failure:ETIMEOUT' });
  });

  it('queued lookups are dropped when the scan ends', async () => {
    const lookup: HostLookup = () => new Promise(() => undefined);
    const g = new NetworkGuard({ lookup, lookupTimeoutMs: 60_000 });
    const pending = Array.from({ length: 5 }, (_, i) => g.checkUrl(`https://h${i}.example/`));
    g.close();
    const settled = await Promise.race([Promise.all(pending.slice(MAX_CONCURRENT_LOOKUPS)), new Promise((r) => setTimeout(() => r('stuck'), 1000))]);
    expect(settled).not.toBe('stuck');
    for (const v of settled as Array<{ ok: boolean; reason?: string }>) expect(v).toMatchObject({ ok: false, reason: 'dns_failure:ECANCELLED' });
  });

  it('a page naming thousands of host names cannot make the scanner resolve them all', async () => {
    const dns = hostileDns({});
    const lookup: HostLookup = async (h) => { dns.calls.push(h); return [{ address: '93.184.216.34', family: 4 }]; };
    const g = new NetworkGuard({ lookup, maxDistinctHosts: 50 });
    const verdicts = await Promise.all(Array.from({ length: 120 }, (_, i) => g.checkUrl(`https://h${i}.example/`)));
    expect(dns.calls.length).toBe(50);
    expect(verdicts.filter((v) => v.ok)).toHaveLength(50);
    expect(verdicts.find((v) => !v.ok)).toMatchObject({ ok: false, reason: 'more than 50 distinct host names in one scan' });
    // Names already resolved keep working; IP literals and refused names cost no lookup at all.
    expect((await g.checkUrl('https://h3.example/other')).ok).toBe(true);
    expect((await g.checkUrl('http://10.0.0.1/')).ok).toBe(false);
    expect(dns.calls.length).toBe(50);
  });

  it('assertPublicHost accepts an injected resolver and never trusts a throwing one', async () => {
    const boom: HostLookup = async () => { throw Object.assign(new Error('x'), { code: 'ESERVFAIL' }); };
    expect(await assertPublicHost('public.example', 443, boom)).toEqual({ ok: false, reason: 'dns_failure:ESERVFAIL' });
    expect(await assertPublicHost('public.example', 443, hostileDns(table).lookup)).toEqual({ ok: true, addresses: ['93.184.216.34'] });
  });
});

describe('links that smuggle an internal address through the scanned site (open redirects, proxies)', () => {
  it.each([
    'https://site.example/out?url=http://127.0.0.1:6379/',
    'https://site.example/go?to=//169.254.169.254/latest/meta-data/',
    'https://site.example/r?u=http%3A%2F%2F10.0.0.1%2Fadmin',
    'https://site.example/r?u=http://[::1]/',
    'https://site.example/r?u=http://2130706433/',
    'https://site.example/r?u=http://localhost:8080/',
    'https://site.example/fetch?src=file:///etc/passwd',
    'https://site.example/fetch?src=gopher://127.0.0.1:25/',
  ])('%s is never requested', (url) => {
    expect(trapReason(url)).toBe('embedded_private_address');
  });

  it('ordinary query values are left alone', () => {
    expect(embedsForbiddenAddress('https://partner.example/')).toBe(false);
    expect(trapReason('https://site.example/out?url=https://partner.example/')).toBeNull();
  });
});
