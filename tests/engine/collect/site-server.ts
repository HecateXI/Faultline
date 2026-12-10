/**
 * Throwaway HTTP servers for the collector's end-to-end tests (independent of fixtures/**).
 *
 *  - startTestSite(): a small "bakery" site on 127.0.0.1, on a free port in 4150-4199 (the fixture range the
 *    network guard allows when SCANNER_ALLOW_LOCAL_FIXTURES=true). It deliberately contains problems: a
 *    control covered by a fixed overlay, horizontal overflow on phones, a broken image, a 404 link, a
 *    script that tries to submit a POST form and open popups, redirects to the cloud metadata address and to a loopback
 *    port outside the allowed range, a robots.txt-disallowed area, and pages for the blocked-start cases.
 *  - startTrapServer(): a loopback server on a port OUTSIDE 4100-4199. The scan must never reach it.
 *
 * Every request is recorded so tests can assert what the scanner did (and did not) send.
 */
import http from 'node:http';
import net from 'node:net';
import zlib from 'node:zlib';

export interface RecordedRequest { method: string; url: string; userAgent: string; at: number }

export interface TestServer {
  port: number;
  origin: string;
  requests: RecordedRequest[];
  close(): Promise<void>;
}

/** A solid-colour RGB PNG of the given size (so "loaded" images have real pixels). */
export function makePng(width: number, height: number, rgb: [number, number, number] = [200, 120, 40]): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) { row[1 + x * 3] = rgb[0]; row[2 + x * 3] = rgb[1]; row[3 + x * 3] = rgb[2]; }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const GIF_1X1 = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

async function listenOn(server: http.Server, ports: number[]): Promise<number> {
  for (const port of ports) {
    const ok = await new Promise<boolean>((resolve) => {
      const onError = () => { server.off('listening', onListening); resolve(false); };
      const onListening = () => { server.off('error', onError); resolve(true); };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, '127.0.0.1');
    });
    if (ok) return port;
  }
  throw new Error(`no free port among ${ports[0]}..${ports[ports.length - 1]}`);
}

function shuffled(from: number, to: number): number[] {
  const list = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

/** A port in the allowed fixture range on which nothing listens (for "unreachable" tests). */
export async function freeFixturePort(): Promise<number> {
  const probe = net.createServer();
  for (const port of shuffled(4150, 4199)) {
    const ok = await new Promise<boolean>((resolve) => {
      probe.once('error', () => resolve(false));
      probe.listen(port, '127.0.0.1', () => resolve(true));
    });
    if (ok) { await new Promise<void>((r) => probe.close(() => r())); return port; }
  }
  throw new Error('no free fixture port');
}

function track(server: http.Server, port: number, requests: RecordedRequest[]): TestServer {
  const sockets = new Set<net.Socket>();
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  return {
    port, origin: `http://127.0.0.1:${port}`, requests,
    close: () => new Promise<void>((resolve) => { for (const s of sockets) s.destroy(); server.close(() => resolve()); }),
  };
}

/** Loopback server on a port outside the fixture range: any request reaching it is an SSRF escape. */
export async function startTrapServer(): Promise<TestServer> {
  const requests: RecordedRequest[] = [];
  const server = http.createServer((req, res) => {
    requests.push({ method: req.method ?? '', url: req.url ?? '', userAgent: String(req.headers['user-agent'] ?? ''), at: Date.now() });
    res.writeHead(200, { 'content-type': 'text/plain' }); res.end('secret');
  });
  server.on('upgrade', (req, socket) => { requests.push({ method: 'UPGRADE', url: req.url ?? '', userAgent: '', at: Date.now() }); socket.destroy(); });
  const port = await listenOn(server, shuffled(4250, 4299));
  return track(server, port, requests);
}

const html = (body: string, head = '', lang = 'en') =>
  `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${head}</head><body>${body}</body></html>`;

export async function startTestSite(opts: { trapPort: number }): Promise<TestServer> {
  const requests: RecordedRequest[] = [];
  const trap = `http://127.0.0.1:${opts.trapPort}`;
  const okPng = makePng(40, 30);

  const pages: Record<string, () => { status?: number; type?: string; body: string | Buffer; headers?: Record<string, string> }> = {
    '/robots.txt': () => ({ type: 'text/plain', body: 'User-agent: *\nDisallow: /private\n\nUser-agent: SomeOtherBot\nDisallow: /\n' }),
    '/': () => ({
      body: html(`
<header><nav>
  <a href="/">Home</a> <a href="/contact">Contact</a> <a href="/services?utm_source=nav#top">Services</a>
  <a href="/private/area">Members</a> <a href="/old-page">Old offer</a> <a href="/moved">Moved</a>
  <a href="/leak">Status</a> <a href="/leak-local">Admin</a> <a href="#">Learn more</a>
</nav></header>
<main>
  <h1>Fresh bread daily</h1>
  <p style="margin-top:320px"><a class="btn" id="book" href="/booking">Book an appointment</a></p>
  <img id="ok-img" src="/ok.png" alt="Our shop" width="40" height="30">
  <img id="broken-img" src="/missing.png" alt="Cake" width="200" height="100">
  <img src="/pixel.gif" width="1" height="1" alt="">
  <img id="leak-img" src="/img-leak" alt="Leak" width="20" height="20">
  <div class="wide" id="wide-banner">Wide promotional banner</div>
  <p>Price: <span>undefined</span></p>
  <p>Our old website once showed "Fatal error" to visitors. A good error page never says:</p>
  <blockquote><p>Fatal error: Uncaught Exception in /var/www/html/index.php on line 3</p></blockquote>
  <p><a href="/files/menu.pdf">Menu (PDF)</a> <a href="https://www.linkedin.com/company/test-bakery">LinkedIn</a> <a href="#missing-section">Jump</a></p>
  <form method="post" action="/submit" id="contact-form">
    <h3>Send us a message</h3>
    <label>Name <input name="name" required></label>
    <label>Email <input type="email" name="email"></label>
    <label>Message <textarea name="message"></textarea></label>
    <button type="submit">Send message</button>
  </form>
  <iframe src="${trap}/frame" width="10" height="10" title="trap"></iframe>
  <p>&copy; 2019 Test Bakery</p>
</main>
<div id="cookie">We use cookies to improve your visit. <button type="button">Accept</button></div>
<script>
  console.error('boom from test page');
  setTimeout(function () { notDefinedFn(); }, 0);
  try { fetch('${trap}/xhr').catch(function () {}); } catch (e) {}
  try { var ws = new WebSocket('ws://127.0.0.1:${opts.trapPort}/ws'); ws.onerror = function () {}; } catch (e) {}
  setTimeout(function () { try { window.open('/popup-target'); window.open('/popup-noopener', '_blank', 'noopener'); } catch (e) {} }, 50);
  setTimeout(function () { try { document.getElementById('contact-form').submit(); } catch (e) {} }, 150);
  setTimeout(function () { try { document.getElementById('contact-form').requestSubmit(); } catch (e) {} }, 300);
</script>`,
      `<title>Test Bakery</title><meta property="og:site_name" content="Test Bakery">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Bakery","name":"Test Bakery","telephone":"+32 9 123 45 67",
 "address":{"@type":"PostalAddress","streetAddress":"Kerkstraat 12","postalCode":"9000","addressLocality":"Gent","addressCountry":"BE"},
 "openingHoursSpecification":[{"@type":"OpeningHoursSpecification","dayOfWeek":["Monday","Tuesday"],"opens":"09:00","closes":"17:00"}]}</script>
<script type="application/ld+json">{ this is not json </script>
<style>
  body { margin: 0; font-family: sans-serif; }
  .wide { width: 600px; height: 40px; background: #eee; }
  #cookie { position: fixed; left: 0; right: 0; top: 30%; height: 40%; background: #fff; z-index: 1000; border-top: 2px solid #333; }
  .btn { display: inline-block; padding: 12px 20px; background: #b00; color: #fff; text-decoration: none; }
</style>`),
    }),
    '/contact': () => ({
      body: html(`
<h1>Contact</h1>
<p>Bel ons: <a href="tel:+3291234567">09 123 45 67</a></p>
<p>Mail: <a href="mailto:Info@TestBakery.be">info@testbakery.be</a> (logo@2x.png)</p>
<address>Kerkstraat 12<br>9000 Gent</address>
<h2>Openingsuren</h2>
<p>Maandag - Vrijdag: 08:00 - 18:00</p><p>Zaterdag: 09:00 - 13:00</p><p>Zondag: gesloten</p>
<h2>Prijzen</h2><ul><li>Croissant € 1,50</li><li>Verjaardagstaart € 25,00</li></ul>
<p><a href="/gone">Oude pagina</a> <a href="/ok.png">Logo</a></p>
<p>Hallo {{ customer.name }}</p>`, '<title>Contact - Test Bakery</title>', 'nl-BE'),
    }),
    '/services': () => ({ body: html('<h1>Our services</h1><p>Wedding cakes and bread.</p><a href="/contact">Contact us</a>', '<title>Services</title>') }),
    '/booking': () => ({ body: html('<h1>Book</h1><iframe src="https://calendly.com/test-bakery/visit" width="300" height="200" title="Booking"></iframe>', '<title>Book an appointment</title>') }),
    '/moved': () => ({ status: 301, body: '', headers: { location: '/services' } }),
    '/leak': () => ({ status: 302, body: '', headers: { location: 'http://169.254.169.254/latest/meta-data/' } }),
    '/leak-local': () => ({ status: 302, body: '', headers: { location: `${trap}/admin` } }),
    '/img-leak': () => ({ status: 302, body: '', headers: { location: `${trap}/img.png` } }),
    '/files/menu.pdf': () => ({ status: 302, body: '', headers: { location: 'http://169.254.169.254/latest/meta-data/iam/' } }),
    '/ok.png': () => ({ type: 'image/png', body: okPng }),
    '/pixel.gif': () => ({ type: 'image/gif', body: GIF_1X1 }),
    '/challenge': () => ({
      status: 503,
      body: html('<h1>Checking your browser before accessing the site.</h1><p>Please enable JavaScript and cookies to continue. Cloudflare Ray ID: 123abc</p>', '<title>Just a moment...</title>'),
    }),
    '/slow': () => ({ body: html('<p>slow</p>', '<title>Slow</title>') }),
  };

  const server = http.createServer((req, res) => {
    requests.push({ method: req.method ?? '', url: req.url ?? '', userAgent: String(req.headers['user-agent'] ?? ''), at: Date.now() });
    const path = (req.url ?? '/').split('?')[0];
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('received'); return; }
    const page = pages[path];
    if (!page) {
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html('<h1>Not found</h1>', '<title>Not found</title>'));
      return;
    }
    const p = page();
    res.writeHead(p.status ?? 200, { 'content-type': p.type ?? 'text/html; charset=utf-8', ...(p.headers ?? {}) });
    if (req.method === 'HEAD') res.end(); else res.end(p.body);
  });
  const port = await listenOn(server, shuffled(4150, 4199));
  return track(server, port, requests);
}
