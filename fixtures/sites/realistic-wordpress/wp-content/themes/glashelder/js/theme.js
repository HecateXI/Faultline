/* Glashelder theme: mobile menu, hero slider, lazy images, cookie consent and the chat bubble. */
(function () {
  'use strict';
  var root = document.documentElement;

  // Mobile menu toggle.
  var toggle = document.querySelector('.menu-toggle');
  var menu = document.getElementById('primary-menu');
  if (toggle && menu) {
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      menu.classList.toggle('is-open', !open);
    });
  }

  // Hero slider (manual: previous / next / dots).
  var slider = document.querySelector('.hero-slider');
  if (slider) {
    var track = slider.querySelector('.slides');
    var slides = [].slice.call(slider.querySelectorAll('.slide'));
    var dots = [].slice.call(slider.querySelectorAll('.slider-dot'));
    var current = 0;
    var show = function (i) {
      current = (i + slides.length) % slides.length;
      track.style.transform = 'translateX(' + (-100 * current) + '%)';
      slides.forEach(function (s, k) {
        var active = k === current;
        s.setAttribute('aria-hidden', active ? 'false' : 'true');
        [].forEach.call(s.querySelectorAll('a'), function (a) { if (active) a.removeAttribute('tabindex'); else a.setAttribute('tabindex', '-1'); });
      });
      dots.forEach(function (d, k) { d.setAttribute('aria-current', k === current ? 'true' : 'false'); });
    };
    slider.querySelector('.slider-prev').addEventListener('click', function () { show(current - 1); });
    slider.querySelector('.slider-next').addEventListener('click', function () { show(current + 1); });
    dots.forEach(function (d, k) { d.addEventListener('click', function () { show(k); }); });
  }

  // Lazy images: the real file is in data-src until the image comes near the viewport.
  var lazy = [].slice.call(document.querySelectorAll('img.lazyload[data-src]'));
  var load = function (img) { img.src = img.getAttribute('data-src'); img.removeAttribute('data-src'); img.classList.remove('lazyload'); img.classList.add('lazyloaded'); };
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); load(e.target); } });
    }, { rootMargin: '200px 0px' });
    lazy.forEach(function (img) { io.observe(img); });
  } else {
    lazy.forEach(load);
  }

  // Cookie consent: shown until the visitor chooses; the page reserves room for it.
  var consent = document.getElementById('consent');
  var sync = function () { root.style.setProperty('--consent-h', (consent && !consent.hidden ? consent.offsetHeight : 0) + 'px'); };
  if (consent) {
    var choice = null;
    try { choice = localStorage.getItem('glashelder-consent'); } catch (e) { /* storage unavailable */ }
    if (!choice) consent.hidden = false;
    [].forEach.call(consent.querySelectorAll('[data-consent]'), function (b) {
      b.addEventListener('click', function () {
        try { localStorage.setItem('glashelder-consent', b.getAttribute('data-consent')); } catch (e) { /* storage unavailable */ }
        consent.hidden = true;
        sync();
      });
    });
    window.addEventListener('resize', sync);
  }
  sync();

  // Chat bubble: opens a small panel with contact options (no third-party chat service).
  var bubble = document.getElementById('chat-bubble');
  var panel = document.getElementById('chat-panel');
  if (bubble && panel) {
    bubble.addEventListener('click', function () {
      var open = panel.hidden;
      panel.hidden = !open;
      bubble.setAttribute('aria-expanded', String(open));
    });
    panel.querySelector('.chat-close').addEventListener('click', function () {
      panel.hidden = true;
      bubble.setAttribute('aria-expanded', 'false');
      bubble.focus();
    });
  }
})();
