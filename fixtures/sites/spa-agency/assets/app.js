/* Pixelwerf Studio — single-page app (History API routing, rendered entirely in the browser). */
(function () {
  'use strict';
  var NAME = 'Pixelwerf Studio';
  var NOTE = 'Demonstration site for {{BRAND}} testing — not a real business.';
  var CONTACT = { tel: '+32 9 330 77 21', telHref: 'tel:+3293307721', email: 'studio@pixelwerf.example', address: 'Werfstraat 12, 9000 Gent' };
  var NAV = [['/', 'Home'], ['/services', 'Services'], ['/work', 'Work'], ['/about', 'About'], ['/contact', 'Contact']];

  var ROUTES = {
    '/': {
      title: NAME + ' — Brand & web design in Gent',
      html:
        '<section class="hero"><div class="wrap hero-grid"><div>' +
        '<p class="eyebrow">Brand &amp; web design studio · Gent</p>' +
        '<h1>Brands and websites for independent businesses</h1>' +
        '<p class="lead">We are a studio of four. We design identities and build fast, accessible websites for shops, makers and restaurants who want to look as good online as they are in real life.</p>' +
        '<div class="actions"><a class="btn" href="/work">See our work</a><a class="btn ghost" href="/contact">Start a project</a></div>' +
        '</div><img src="/assets/img/hero-shapes.svg" alt="Abstract shapes in the studio colours" width="460" height="340"></div></section>' +
        '<section class="wrap"><h2>What we do</h2><div class="cards">' +
        '<article class="card"><h3>Brand identity</h3><p>Logo, typography, colours and a guide your team can actually use.</p></article>' +
        '<article class="card"><h3>Websites</h3><p>Hand-built sites that load fast on any phone.</p></article>' +
        '<article class="card"><h3>Care plans</h3><p>Updates, backups and small changes every month.</p></article>' +
        '</div><p><a href="/services">More about our services</a></p></section>'
    },
    '/services': {
      title: 'Services | ' + NAME,
      html:
        '<section class="wrap narrow"><h1>Services</h1>' +
        '<p class="lead">Every project starts with a workshop day in our studio.</p>' +
        '<h2>Brand identity</h2><p>From EUR 3,500. Four to six weeks.</p>' +
        '<h2>Website</h2><p>From EUR 6,000. Eight to ten weeks, including copywriting support.</p>' +
        '<h2>Care plan</h2><p>EUR 95 per month. Updates, backups, uptime checks and one hour of changes.</p>' +
        '<p><a class="btn" href="/contact">Ask for a proposal</a></p></section>'
    },
    '/work': {
      title: 'Work | ' + NAME,
      html:
        '<section class="wrap"><h1>Selected work</h1><div class="cards">' +
        '<article class="card"><img src="/assets/img/bloom-cover.svg" alt="Bloom Florists website on a phone" width="360" height="220"><h2 class="h3"><a href="/case-studies/bloom">Bloom Florists</a></h2><p>New identity and a shop for same-day flower delivery.</p></article>' +
        '<article class="card"><img src="/assets/img/harbour-cover.svg" alt="Harbour Coffee menu boards" width="360" height="220"><h2 class="h3"><a href="/case-studies/harbour">Harbour Coffee</a></h2><p>Menu design and a website for three coffee bars.</p></article>' +
        '<article class="card"><img src="/assets/img/acme-cover.png" alt="Acme Bikes website on a laptop" width="360" height="220"><h2 class="h3"><a href="/case-studies/acme">Acme Bikes</a></h2><p>A booking site for bike repairs.</p></article>' +
        '</div></section>'
    },
    '/case-studies/bloom': {
      title: 'Bloom Florists | ' + NAME,
      html:
        '<section class="wrap narrow"><p><a href="/work">← All work</a></p><h1>Bloom Florists</h1>' +
        '<img src="/assets/img/bloom-cover.svg" alt="Bloom Florists website on a phone" width="360" height="220">' +
        '<p class="lead">A family florist wanted to take same-day orders online without a marketplace taking a cut.</p>' +
        '<p>We designed a new identity around their hand-tied bouquets and built a small shop with delivery slots.</p></section>'
    },
    '/case-studies/harbour': {
      title: 'Harbour Coffee | ' + NAME,
      html:
        '<section class="wrap narrow"><p><a href="/work">← All work</a></p><h1>Harbour Coffee</h1>' +
        '<img src="/assets/img/harbour-cover.svg" alt="Harbour Coffee menu boards" width="360" height="220">' +
        '<p class="lead">Three coffee bars, one menu that changes every season.</p>' +
        '<p>We designed menu boards that staff can update themselves and a website that shows the current menu of each bar.</p></section>'
    },
    '/about': {
      title: 'About | ' + NAME,
      html:
        '<section class="wrap narrow"><h1>About the studio</h1>' +
        '<p class="lead">Pixelwerf was founded in 2015 in a former shipyard office in Gent. We are four people: two designers, a developer and a project lead.</p>' +
        '<p>We only take on a handful of projects at a time, so you always talk to the people doing the work.</p></section>'
    },
    '/contact': {
      title: 'Contact | ' + NAME,
      html:
        '<section class="wrap narrow"><h1>Start a project</h1>' +
        '<p class="lead">Tell us about your business and what you need. We reply within two working days.</p>' +
        '<dl class="facts"><dt>Email</dt><dd><a href="mailto:' + CONTACT.email + '">' + CONTACT.email + '</a></dd>' +
        '<dt>Phone</dt><dd><a href="' + CONTACT.telHref + '">' + CONTACT.tel + '</a></dd>' +
        '<dt>Studio</dt><dd>' + CONTACT.address + '</dd></dl>' +
        '<p><a class="btn" href="mailto:' + CONTACT.email + '?subject=New%20project">Email us about your project</a></p></section>'
    }
  };

  var NOT_FOUND = { title: 'Page not found | ' + NAME, html: '<section class="wrap narrow"><h1>Page not found</h1><p><a href="/">Back to the home page</a></p></section>' };

  function layout(path, content) {
    var nav = NAV.map(function (item) {
      return '<li><a href="' + item[0] + '"' + (item[0] === path ? ' aria-current="page"' : '') + '>' + item[1] + '</a></li>';
    }).join('');
    return '<header class="top"><div class="wrap bar"><a class="logo" href="/"><img src="/assets/img/logo.svg" alt="" width="36" height="36"> ' + NAME + '</a>' +
      '<nav aria-label="Main"><ul>' + nav + '</ul></nav></div></header>' +
      '<main id="main">' + content + '</main>' +
      '<footer class="bottom"><div class="wrap foot-grid"><div><strong>' + NAME + '</strong><br>' + CONTACT.address + '</div>' +
      '<div><a href="' + CONTACT.telHref + '">' + CONTACT.tel + '</a><br><a href="mailto:' + CONTACT.email + '">' + CONTACT.email + '</a></div></div>' +
      '<div class="wrap"><p>© ' + new Date().getFullYear() + ' ' + NAME + '</p><p class="fixture-note">' + NOTE + '</p></div></footer>';
  }

  function render() {
    var path = location.pathname.length > 1 ? location.pathname.replace(/\/+$/, '') : '/';
    var route = ROUTES[path] || NOT_FOUND;
    document.title = route.title;
    document.getElementById('app').innerHTML = layout(path, route.html);
  }

  document.addEventListener('click', function (event) {
    var a = event.target.closest ? event.target.closest('a[href]') : null;
    if (!a || a.target || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var url = new URL(a.getAttribute('href'), location.href);
    if (url.origin !== location.origin || url.protocol.indexOf('http') !== 0) return;
    event.preventDefault();
    history.pushState(null, '', url.pathname + url.search + url.hash);
    render();
    window.scrollTo(0, 0);
  });
  window.addEventListener('popstate', render);
  render();
})();
