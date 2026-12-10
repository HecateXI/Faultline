/* Bakkerij De Zonnebloem: current year in the footer and the cookie notice. */
(function () {
  var year = String(new Date().getFullYear());
  document.querySelectorAll('[data-current-year]').forEach(function (el) { el.textContent = year; });

  var note = document.getElementById('cookie-note');
  if (!note) return;
  function hide() { note.hidden = true; document.body.classList.remove('has-cookie-note'); }
  try { if (localStorage.getItem('zonnebloem-notice-seen') === '1') hide(); } catch (e) { /* storage unavailable */ }
  document.getElementById('cookie-ok').addEventListener('click', function () {
    hide();
    try { localStorage.setItem('zonnebloem-notice-seen', '1'); } catch (e) { /* storage unavailable */ }
  });
})();
