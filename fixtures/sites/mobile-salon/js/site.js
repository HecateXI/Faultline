/* Kapsalon Lavendel: cookie banner choice. */
(function () {
  var banner = document.getElementById('cookie-banner');
  if (!banner) return;
  try { if (localStorage.getItem('lavendel-cookies')) banner.hidden = true; } catch (e) { /* storage unavailable */ }
  banner.querySelectorAll('[data-cookie]').forEach(function (button) {
    button.addEventListener('click', function () {
      try { localStorage.setItem('lavendel-cookies', button.getAttribute('data-cookie')); } catch (e) { /* storage unavailable */ }
      banner.hidden = true;
    });
  });
})();
