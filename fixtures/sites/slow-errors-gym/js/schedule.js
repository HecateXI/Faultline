/* Loads this week's schedule from the booking backend. */
(function () {
  var body = document.getElementById('schedule-body');
  fetch('/api/schedule')
    .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
    .then(function (rows) {
      rows.forEach(function (r) {
        var tr = document.createElement('tr');
        [r.day, r.time, r.name, r.coach].forEach(function (v) { var td = document.createElement('td'); td.textContent = v; tr.appendChild(td); });
        body.appendChild(tr);
      });
    })
    .catch(function () { /* leave the schedule empty */ });
})();
