import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/* DNS is mocked: tests must not depend on the network, and we need hostile answers (private, mixed, mapped). */
const DNS: Record<string, Array<{ address: string; family: number }> | string> = {
  'public.example': [{ address: '93.184.216.34', family: 4 }],
  'dual.example': [{ address: '2606:2800:220:1:248:1893:25c8:1946', family: 6 }, { address: '93.184.216.34', family: 4 }],
  'mixed.example': [{ address: '93.184.216.34', family: 4 }, { address: '10.0.0.5', family: 4 }],
  'loopback.example': [{ address: '127.0.0.1', family: 4 }],
  'metadata.example': [{ address: '169.254.169.254', family: 4 }],
  'cgnat.example': [{ address: '100.64.1.1', family: 4 }],
  'mapped.example': [{ address: '::ffff:127.0.0.1', family: 6 }],
  'ula.example': [{ address: 'fd12:3456::1', family: 6 }],
  'empty.example': [],
  'nx.example': 'ENOTFOUND',
};
const lookupCalls: string[] = [];
vi.mock('node:dns/promises', () => {
  const lookup = async (host: string) => {
    lookupCalls.push(host);
    const r = DNS[host];
    if (r === undefined || typeof r === 'string') throw Object.assign(new Error(`lookup ${host}`), { code: typeof r === 'string' ? r : 'ENOTFOUND' });
    return r;
  };
  return { lookup, default: { lookup } };
});

const { normalizeTargetUrl, assertPublicHost, isFixtureAllowed, forbiddenHostnameReason, classifyIp, isIpLiteral } = await import('@/engine/safety/url');
const { NetworkGuard } = await import('@/engine/safety/guard');

const saved = process.env.SCANNER_ALLOW_LOCAL_FIXTURES;
beforeEach(() => { delete process.env.SCANNER_ALLOW_LOCAL_FIXTURES; lookupCalls.length = 0; });
afterEach(() => { if (saved === undefined) delete process.env.SCANNER_ALLOW_LOCAL_FIXTURES; else process.env.SCANNER_ALLOW_LOCAL_FIXTURES = saved; });

describe('normalizeTargetUrl: accepted inputs', () => {
  it.each([
    ['example.com', 'https://example.com/', 'example.com'],
    ['  Example.COM  ', 'https://example.com/', 'example.com'],
    ['www.bakkerij-jan.be/contact?x=1', 'https://www.bakkerij-jan.be/contact?x=1', 'www.bakkerij-jan.be'],
    ['http://example.com', 'http://example.com/', 'example.com'],
    ['HTTPS://EXAMPLE.COM/Path', 'https://example.com/Path', 'example.com'],
    ['https://user:secret@example.com/a#section', 'https://example.com/a', 'example.com'],
    ['https://example.com./', 'https://example.com/', 'example.com'],
    ['example.com:8443', 'https://example.com:8443/', 'example.com'],
    ['http://example.com:8080/x', 'http://example.com:8080/x', 'example.com'],
    ['https://example.com:443/', 'https://example.com/', 'example.com'],
    ['//example.com/x', 'https://example.com/x', 'example.com'],
    ['https://xn--bcher-kva.example/', 'https://xn--bcher-kva.example/', 'xn--bcher-kva.example'],
    ['https://bücher.example/', 'https://xn--bcher-kva.example/', 'xn--bcher-kva.example'],
    ['8.8.8.8', 'https://8.8.8.8/', '8.8.8.8'],
    ['https://[2606:4700:4700::1111]/', 'https://[2606:4700:4700::1111]/', '2606:4700:4700::1111'],
  ])('%s -> %s', (input, url, hostname) => {
    const r = normalizeTargetUrl(input);
    expect(r).toEqual({ ok: true, url, hostname });
  });
});

describe('normalizeTargetUrl: rejected inputs', () => {
  it.each([
    ['', 'invalid'],
    ['   ', 'invalid'],
    ['not a url', 'invalid'],
    ['https://exa mple.com', 'invalid'],
    ['https://example.com/<script>', 'invalid'],
    ['ftp://example.com/', 'unsupported_scheme'],
    ['file:///etc/passwd', 'unsupported_scheme'],
    ['javascript:alert(1)', 'unsupported_scheme'],
    ['data:text/html,hi', 'unsupported_scheme'],
    ['mailto:info@example.com', 'unsupported_scheme'],
    ['chrome://settings', 'unsupported_scheme'],
    ['ws://example.com/', 'unsupported_scheme'],
    ['localhost', 'forbidden_host'],
    ['http://LOCALHOST./', 'forbidden_host'],
    ['http://localhost:3000/', 'forbidden_host'],
    ['printer.local', 'forbidden_host'],
    ['http://api.internal/', 'forbidden_host'],
    ['http://metadata.google.internal/computeMetadata/v1/', 'forbidden_host'],
    ['http://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion/', 'forbidden_host'],
    ['http://intranet/', 'forbidden_host'],
    ['http://127.0.0.1/', 'forbidden_host'],
    ['http://127.1/', 'forbidden_host'],
    ['http://2130706433/', 'forbidden_host'],          // decimal 127.0.0.1
    ['http://0x7f.1/', 'forbidden_host'],              // hex
    ['http://0x7f000001/', 'forbidden_host'],
    ['http://017700000001/', 'forbidden_host'],        // octal
    ['http://0177.0.0.1/', 'forbidden_host'],
    ['http://example.com@127.0.0.1/', 'forbidden_host'], // userinfo trick: the host is 127.0.0.1
    ['http://example.com:80@169.254.169.254/latest/meta-data/', 'forbidden_host'],
    ['http://10.0.0.1/', 'forbidden_host'],
    ['http://172.16.5.4/', 'forbidden_host'],
    ['http://192.168.1.1/', 'forbidden_host'],
    ['http://169.254.169.254/latest/meta-data/', 'forbidden_host'],
    ['http://100.64.0.1/', 'forbidden_host'],
    ['http://0.0.0.0/', 'forbidden_host'],
    ['http://0/', 'forbidden_host'],
    ['http://255.255.255.255/', 'forbidden_host'],
    ['http://224.0.0.1/', 'forbidden_host'],
    ['http://[::1]/', 'forbidden_host'],
    ['http://[::]/', 'forbidden_host'],
    ['http://[::ffff:127.0.0.1]/', 'forbidden_host'],  // IPv4-mapped
    ['http://[::ffff:a9fe:a9fe]/', 'forbidden_host'],  // mapped 169.254.169.254
    ['http://[fe80::1]/', 'forbidden_host'],
    ['http://[fd00::1]/', 'forbidden_host'],
    ['http://[ff02::1]/', 'forbidden_host'],
    ['http://[64:ff9b::7f00:1]/', 'forbidden_host'],   // NAT64 embedding 127.0.0.1
    ['http://[2002:7f00:1::]/', 'forbidden_host'],     // 6to4 embedding 127.0.0.1
    ['example.com:22', 'forbidden_host'],
    ['https://example.com:6379/', 'forbidden_host'],
    ['http://127.0.0.1:4101/', 'forbidden_host'],       // fixtures only with the env flag
  ])('%s -> %s', (input, reason) => {
    const r = normalizeTargetUrl(input);
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.reason).toBe(reason); expect(r.message.length).toBeGreaterThan(5); }
  });
});

describe('fixture allowance', () => {
  it('only with SCANNER_ALLOW_LOCAL_FIXTURES=true, only loopback, only ports 4100-4199', () => {
    expect(isFixtureAllowed('127.0.0.1', 4101)).toBe(false);
    process.env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
    expect(isFixtureAllowed('127.0.0.1', 4101)).toBe(true);
    expect(isFixtureAllowed('localhost', 4199)).toBe(true);
    expect(isFixtureAllowed('127.0.0.1', '4150')).toBe(true);
    expect(isFixtureAllowed('127.0.0.1', 4099)).toBe(false);
    expect(isFixtureAllowed('127.0.0.1', 4200)).toBe(false);
    expect(isFixtureAllowed('127.0.0.1', 80)).toBe(false);
    expect(isFixtureAllowed('127.0.0.2', 4101)).toBe(false);
    expect(isFixtureAllowed('10.0.0.1', 4101)).toBe(false);
    expect(isFixtureAllowed('example.com', 4101)).toBe(false);
    expect(isFixtureAllowed('127.0.0.1', undefined)).toBe(false);
    process.env.SCANNER_ALLOW_LOCAL_FIXTURES = '1';
    expect(isFixtureAllowed('127.0.0.1', 4101)).toBe(false);
  });

  it('normalizeTargetUrl accepts fixture addresses (http) when allowed', () => {
    process.env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
    expect(normalizeTargetUrl('127.0.0.1:4101')).toEqual({ ok: true, url: 'http://127.0.0.1:4101/', hostname: '127.0.0.1' });
    expect(normalizeTargetUrl('http://localhost:4105/menu')).toEqual({ ok: true, url: 'http://localhost:4105/menu', hostname: 'localhost' });
    expect(normalizeTargetUrl('http://127.0.0.1:4200/').ok).toBe(false);
    expect(normalizeTargetUrl('http://127.0.0.1/').ok).toBe(false);
  });
});

describe('classifyIp', () => {
  it.each([
    ['8.8.8.8', true], ['1.1.1.1', true], ['93.184.216.34', true], ['2606:4700:4700::1111', true], ['2a00:1450:4001:80b::200e', true],
    ['127.0.0.1', false], ['127.255.255.254', false], ['10.1.2.3', false], ['172.16.0.1', false], ['172.31.255.255', false], ['192.168.0.1', false],
    ['169.254.169.254', false], ['169.254.0.1', false], ['100.64.0.1', false], ['100.127.255.254', false], ['0.0.0.0', false], ['0.1.2.3', false],
    ['255.255.255.255', false], ['224.0.0.251', false], ['239.255.255.250', false], ['192.0.2.1', false], ['198.51.100.7', false], ['203.0.113.9', false],
    ['198.18.0.1', false], ['240.0.0.1', false],
    ['::1', false], ['::', false], ['fe80::1', false], ['fc00::1', false], ['fd12:3456::1', false], ['ff02::1', false], ['::ffff:127.0.0.1', false],
    ['::ffff:8.8.8.8', false], ['::127.0.0.1', false], ['64:ff9b::808:808', false], ['2002:0a00:0001::1', false], ['2001::1', false], ['2001:db8::1', false],
    ['4000::1', false], ['[::1]', false],
    ['2130706433', false], ['0x7f.1', false], ['017700000001', false],
    ['not-an-ip', false], ['', false],
  ])('%s public=%s', (ip, isPublic) => {
    expect(classifyIp(ip).public).toBe(isPublic);
  });

  it('reports a reason for refused addresses and the canonical form for public ones', () => {
    expect(classifyIp('169.254.169.254')).toEqual({ public: false, reason: 'ipv4_linkLocal' });
    expect(classifyIp('::ffff:10.0.0.1')).toEqual({ public: false, reason: 'ipv4_mapped_ipv6' });
    expect(classifyIp('2606:4700:4700:0:0:0:0:1111')).toEqual({ public: true, family: 6, address: '2606:4700:4700:0:0:0:0:1111' });
    expect(isIpLiteral('[::1]')).toBe(true);
    expect(isIpLiteral('example.com')).toBe(false);
  });
});

describe('forbiddenHostnameReason', () => {
  it.each([
    ['example.com', null], ['shop.bakkerij-jan.be', null], ['my_site.example.org', null],
    ['localhost', 'local host name'], ['router.lan', 'reserved suffix .lan'], ['nas.home.arpa', 'reserved suffix .home.arpa'],
    ['foo.test', 'reserved suffix .test'], ['single', 'single-label host name'], ['-bad-.example.com', 'malformed host name'],
  ])('%s', (host, reason) => {
    expect(forbiddenHostnameReason(host)).toBe(reason);
  });
});

describe('assertPublicHost (DNS)', () => {
  it.each([
    ['public.example', true],
    ['dual.example', true],
    ['mixed.example', false],      // ANY private record rejects the host
    ['loopback.example', false],
    ['metadata.example', false],
    ['cgnat.example', false],
    ['mapped.example', false],
    ['ula.example', false],
    ['empty.example', false],
    ['nx.example', false],
    ['localhost', false],
    ['127.0.0.1', false],
    ['8.8.8.8', true],
    ['[::1]', false],
  ])('%s ok=%s', async (host, ok) => {
    const v = await assertPublicHost(host);
    expect(v.ok).toBe(ok);
  });

  it('returns every validated address, IPv4 first', async () => {
    expect(await assertPublicHost('dual.example')).toEqual({ ok: true, addresses: ['93.184.216.34', '2606:2800:220:1:248:1893:25c8:1946'] });
  });

  it('labels DNS failures distinctly (unreachable, not forbidden)', async () => {
    expect(await assertPublicHost('nx.example')).toEqual({ ok: false, reason: 'dns_failure:ENOTFOUND' });
    expect(await assertPublicHost('mixed.example')).toEqual({ ok: false, reason: 'resolves to a non-public address (ipv4_private)' });
  });

  it('IP literals and forbidden names never hit DNS', async () => {
    await assertPublicHost('8.8.8.8');
    await assertPublicHost('10.0.0.1');
    await assertPublicHost('printer.local');
    expect(lookupCalls).toEqual([]);
  });

  it('allows the loopback fixture ports only with the env flag', async () => {
    expect((await assertPublicHost('127.0.0.1', 4101)).ok).toBe(false);
    process.env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
    expect(await assertPublicHost('127.0.0.1', 4101)).toEqual({ ok: true, addresses: ['127.0.0.1'] });
    expect((await assertPublicHost('127.0.0.1', 4250)).ok).toBe(false);
    expect((await assertPublicHost('127.0.0.1')).ok).toBe(false);
  });
});

describe('NetworkGuard', () => {
  it('validates scheme, port and host of URLs', async () => {
    const g = new NetworkGuard();
    expect((await g.checkUrl('https://public.example/a')).ok).toBe(true);
    expect((await g.checkUrl('wss://public.example/socket')).ok).toBe(true);
    expect(await g.checkUrl('ftp://public.example/')).toMatchObject({ ok: false, reason: 'scheme ftp: not allowed' });
    expect(await g.checkUrl('file:///etc/passwd')).toMatchObject({ ok: false });
    expect(await g.checkUrl('chrome://settings')).toMatchObject({ ok: false });
    expect(await g.checkUrl('https://public.example:22/')).toMatchObject({ ok: false, reason: 'port 22 not allowed' });
    expect(await g.checkUrl('http://metadata.example/')).toMatchObject({ ok: false });
    expect(await g.checkUrl('http://169.254.169.254/latest/meta-data/')).toMatchObject({ ok: false });
    expect(await g.checkUrl('http://2130706433/')).toMatchObject({ ok: false });
    expect(await g.checkUrl('http://example.com@127.0.0.1/')).toMatchObject({ ok: false });
    expect(await g.checkUrl('not a url')).toMatchObject({ ok: false, reason: 'invalid url' });
    expect(await g.checkUrl('http://nx.example/')).toMatchObject({ ok: false, dnsFailure: true });
  });

  it('caches one DNS answer per host and port for the whole scan (pinned)', async () => {
    const g = new NetworkGuard();
    const a = await g.checkUrl('https://public.example/a');
    const b = await g.checkUrl('https://public.example/b?x=1');
    const c = await g.checkHost('PUBLIC.EXAMPLE.', 443);
    expect(lookupCalls.filter((h) => h === 'public.example')).toHaveLength(1);
    expect(a).toEqual(b);
    expect(c).toEqual(a);
    expect(a).toMatchObject({ ok: true, hostname: 'public.example', port: 443, addresses: ['93.184.216.34'] });
  });

  it('remembers the host:port targets it refused', () => {
    const g = new NetworkGuard();
    g.noteBlocked('http://169.254.169.254/latest', 'link-local');
    g.noteBlocked('[fd00::1]:443', 'unique-local'); // CONNECT-style target from the egress proxy
    expect(g.wasBlocked('http://169.254.169.254/other/path')).toBe(true);
    expect(g.wasBlocked('http://169.254.169.254:80/')).toBe(true);
    expect(g.wasBlocked('https://169.254.169.254/')).toBe(false); // different port
    expect(g.wasBlocked('https://[FD00::1]/x')).toBe(true);
    expect(g.wasBlocked('https://public.example/')).toBe(false);
    expect(g.wasBlocked('not a url')).toBe(false);
    expect(g.blockedLog).toHaveLength(2);
  });
});
