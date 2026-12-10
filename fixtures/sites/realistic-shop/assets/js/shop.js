/* Atelier Vlas shop: product grid from /data/products.json, hash-router category filter (#/category/x),
   basket in localStorage (no network request), sticky add-to-basket bar on product pages. */
(function () {
  'use strict';
  var KEY = 'atelier-vlas-basket';
  var LABELS = { all: 'All products', aprons: 'Aprons', kitchen: 'Kitchen', table: 'Table linen' };

  var read = function () { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  var count = function () { return read().reduce(function (n, i) { return n + i.qty; }, 0); };
  var updateCount = function () { [].forEach.call(document.querySelectorAll('[data-basket-count]'), function (el) { el.textContent = String(count()); }); };
  var write = function (items) { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { /* storage unavailable */ } updateCount(); };
  var eur = function (n) { return 'EUR ' + n.toFixed(2); };
  var toastTimer = null;
  var toast = function (msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2500);
  };
  var add = function (slug, qty) {
    var items = read();
    var found = items.filter(function (i) { return i.slug === slug; })[0];
    if (found) found.qty += qty; else items.push({ slug: slug, qty: qty });
    write(items);
    toast('Added to your basket');
  };
  var productsPromise = null;
  var products = function () { return productsPromise || (productsPromise = fetch('/data/products.json').then(function (r) { return r.json(); })); };
  var el = function (tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text) n.textContent = text;
    return n;
  };
  var priceNode = function (p) {
    var wrap = el('p', { class: 'price' });
    if (p.was) {
      var was = el('s', { class: 'price-was' });
      was.appendChild(el('span', { class: 'sr-only' }, 'Was '));
      was.appendChild(document.createTextNode(eur(p.was)));
      wrap.appendChild(was);
      wrap.appendChild(document.createTextNode(' '));
    }
    var now = el('strong', { class: 'price-now' });
    if (p.was) now.appendChild(el('span', { class: 'sr-only' }, 'now '));
    now.appendChild(document.createTextNode(eur(p.price)));
    wrap.appendChild(now);
    return wrap;
  };

  // Product grid (home page), filtered by the hash route.
  var grid = document.getElementById('product-grid');
  if (grid) {
    var render = function (list) {
      var m = location.hash.match(/^#\/category\/([a-z-]+)/);
      var cat = m && LABELS[m[1]] ? m[1] : 'all';
      document.getElementById('grid-title').textContent = LABELS[cat];
      [].forEach.call(document.querySelectorAll('#category-chips a'), function (a) {
        a.setAttribute('aria-current', a.getAttribute('href') === '#/category/' + cat ? 'true' : 'false');
      });
      grid.textContent = '';
      list.filter(function (p) { return cat === 'all' || p.category === cat; }).forEach(function (p) {
        var card = el('article', { class: 'product-card' });
        var link = el('a', { href: '/product/' + p.slug });
        link.appendChild(el('img', { src: p.image, alt: p.name + ' in ' + p.colour, width: '320', height: '240', loading: 'lazy' }));
        link.appendChild(el('h3', {}, p.name));
        card.appendChild(link);
        card.appendChild(priceNode(p));
        var btn = el('button', { type: 'button', class: 'btn' }, 'Add to basket');
        btn.addEventListener('click', function () { add(p.slug, 1); });
        card.appendChild(btn);
        grid.appendChild(card);
      });
    };
    products().then(function (list) {
      render(list);
      window.addEventListener('hashchange', function () { render(list); });
    });
    var filterToggle = document.getElementById('filter-toggle');
    var chips = document.getElementById('category-chips');
    if (filterToggle && chips) {
      filterToggle.addEventListener('click', function () {
        var open = filterToggle.getAttribute('aria-expanded') === 'true';
        filterToggle.setAttribute('aria-expanded', String(!open));
        chips.classList.toggle('is-open', !open);
      });
    }
  }

  // Product page: add to basket, plus a sticky bar on phones once the main button has scrolled away.
  var addBtn = document.getElementById('add-to-basket');
  if (addBtn) {
    var qty = document.getElementById('qty');
    addBtn.addEventListener('click', function () { add(addBtn.getAttribute('data-slug'), Number(qty ? qty.value : 1)); });
    var bar = document.querySelector('.sticky-buy');
    if (bar) {
      bar.querySelector('[data-add]').addEventListener('click', function () { add(addBtn.getAttribute('data-slug'), 1); });
      // Shown only once the main button has scrolled up out of view, so the bar never duplicates or covers it.
      var syncBar = function () { bar.hidden = addBtn.getBoundingClientRect().bottom >= 0; };
      window.addEventListener('scroll', syncBar, { passive: true });
      window.addEventListener('resize', syncBar);
      syncBar();
    }
  }

  // Basket page.
  var basket = document.getElementById('basket');
  if (basket) {
    var checkout = document.getElementById('checkout-btn');
    checkout.addEventListener('click', function () { if (!checkout.disabled) location.href = '/checkout'; });
    var renderBasket = function (list) {
      var items = read().filter(function (i) { return list.some(function (p) { return p.slug === i.slug; }); });
      var empty = document.getElementById('basket-empty');
      var box = document.getElementById('basket-items');
      empty.hidden = items.length > 0;
      box.hidden = items.length === 0;
      checkout.disabled = items.length === 0;
      document.getElementById('checkout-hint').hidden = items.length > 0;
      box.textContent = '';
      if (!items.length) return;
      var table = el('table', { class: 'basket-table' });
      var head = el('tr');
      ['Product', 'Quantity', 'Line total', ''].forEach(function (h) { head.appendChild(el('th', { scope: 'col' }, h)); });
      table.appendChild(el('thead')).appendChild(head);
      var body = table.appendChild(el('tbody'));
      var total = 0;
      items.forEach(function (i) {
        var p = list.filter(function (x) { return x.slug === i.slug; })[0];
        var row = el('tr');
        row.appendChild(el('td', {}, p.name));
        row.appendChild(el('td', {}, String(i.qty)));
        row.appendChild(el('td', {}, eur(p.price * i.qty)));
        var cell = el('td');
        var remove = el('button', { type: 'button', class: 'btn btn-outline btn-small' }, 'Remove');
        remove.addEventListener('click', function () { write(read().filter(function (x) { return x.slug !== i.slug; })); renderBasket(list); });
        cell.appendChild(remove);
        row.appendChild(cell);
        body.appendChild(row);
        total += p.price * i.qty;
      });
      box.appendChild(table);
      box.appendChild(el('p', { class: 'basket-total' }, 'Total: ' + eur(total)));
    };
    products().then(renderBasket);
  }

  updateCount();
})();
