/* reset-requests.js - tells the Admin who asked for a password reset (login page "Forgot password?"). v4.5.4 */
(function () {
  'use strict';
  function go() {
    var me = window.ERPUser; if (!me || me.role !== 'Owner' || me.buildings !== '*') return;
    fetch('/api/reset-requests', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.requests || !j.requests.length) return;
      var host = document.getElementById('tab-users'); if (!host || document.getElementById('reset-req-banner')) return;
      var b = document.createElement('div'); b.id = 'reset-req-banner'; b.className = 'glass-card card-pad'; b.setAttribute('role', 'status');
      b.innerHTML = '<h2 class="card-heading">Password reset requests</h2><p class="card-sub">Open the user below, type a temporary password (8 characters or more) and save. Tell the person, and ask them to change it after sign in.</p><ul style="margin:6px 0 0 18px">' +
        j.requests.map(function (r) { return '<li><b>' + String(r.name || r.username).replace(/[<>&"]/g, '') + '</b> (' + String(r.username).replace(/[<>&"]/g, '') + ') · ' + String(r.at).slice(0, 16).replace('T', ' ') + (r.note ? ' · ' + String(r.note).replace(/[<>&"]/g, '') : '') + '</li>'; }).join('') + '</ul>';
      host.insertBefore(b, host.firstChild);
    }).catch(function () { /* ignore */ });
  }
  document.addEventListener('DOMContentLoaded', function () { setTimeout(go, 2500); });
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('.nav-tab[data-tab="users"]'); if (t) setTimeout(go, 400); });
})();
