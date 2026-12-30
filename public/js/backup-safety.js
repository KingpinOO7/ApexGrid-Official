/* backup-safety.js - v4.4.0. Adds "Automatic backups", "Second backup folder" and "Activity log" to Setup > Backup (Admin only).
   Talks to /api/backup-status, /api/backup-settings and /api/activity. Hidden when the server has no sign-in (single-PC file mode). */
(function () {
  'use strict';
  var card = document.getElementById('setup-backup-card');
  if (!card) return;
  var box = document.createElement('div'); box.id = 'erp-safety'; box.className = 'erp-safety'; box.hidden = true; card.appendChild(box);
  var WORDS = { 'sign in': 'Signed in', 'sign in failed': 'Wrong password tried', 'sign out': 'Signed out', 'user added': 'Added a user', 'user changed': 'Changed a user', 'building added': 'Added a building', 'building edited': 'Edited a building', 'building archived': 'Archived a building', 'building restored': 'Restored a building', 'save': 'Saved data', 'manual backup': 'Backed up now', 'daily backup': 'Daily backup at 12:00 AM', 'restore': 'Restored a backup', 'second backup folder': 'Second backup folder' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function is24() { var b = document.getElementById('muscat-clock-fmt-btn'); return !!b && b.textContent.trim() === '24H'; }
  function when(iso) {
    if (!iso) return 'never';
    try { return new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Muscat', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: !is24() }); } catch (e) { return iso; }
  }
  function api(path, body) {
    return fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Request failed'); return j; }); });
  }
  function draw(st, act) {
    box.hidden = false;
    var rows = (act.entries || []).map(function (e) {
      return '<tr><td>' + esc(when(e.at)) + '</td><td>' + esc(e.name || e.user) + '</td><td>' + esc(WORDS[e.action] || e.action) + '</td><td class="erp-act-d">' + esc(e.detail) + '</td></tr>';
    }).join('') || '<tr><td colspan="4">Nothing recorded yet.</td></tr>';
    box.innerHTML =
      '<h2 class="card-heading" style="margin-top:18px">Automatic backups</h2>' +
      '<p class="card-sub">The server makes a backup by itself at 12:00 AM Muscat time every day (the last ' + st.keepDaily + ' days are kept) and within a minute after anyone saves (the last ' + st.keepRolling + ' are kept). Backups only happen while the server window is open.</p>' +
      '<p class="erp-safe-line">Last backup: <b>' + esc(when(st.lastBackupAt)) + '</b> &middot; ' + st.count + ' backup file' + (st.count === 1 ? '' : 's') + ' in the server folder</p>' +
      '<h3 class="erp-safe-h">Second backup folder</h3>' +
      '<p class="card-sub">Every backup is also copied here. Use a USB drive, a OneDrive folder or a folder on another computer, so a broken disk cannot take your only copy.</p>' +
      '<div class="erp-safe-row"><input id="erp-bk2-path" class="search-input" placeholder="For example D:\\ERP-Backups" value="' + esc(st.secondFolder) + '" aria-label="Second backup folder"><button type="button" class="btn btn-primary" id="erp-bk2-save">Save folder</button><button type="button" class="btn" id="erp-bk2-clear">Switch off</button></div>' +
      (st.secondFolder ? '<p class="erp-safe-line">' + (st.lastCopyError ? '<span class="erp-bad">' + esc(st.lastCopyError) + '</span>' : 'Last copy: <b>' + esc(when(st.lastCopyAt)) + '</b>') + '</p>' : '') +
      '<p class="erp-safe-line" id="erp-bk2-msg" role="status"></p>' +
      '<h3 class="erp-safe-h">Activity log</h3><p class="card-sub">Who signed in, saved or changed something, and when. The newest 100 entries.</p>' +
      '<div class="erp-act-wrap"><table class="erp-act"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="erp-safe-row"><button type="button" class="btn" id="erp-act-refresh">Refresh</button></div>';
  }
  function load() {
    Promise.all([api('/api/backup-status'), api('/api/activity?limit=100')]).then(function (r) { draw(r[0], r[1]); }).catch(function () { box.hidden = true; });
  }
  function msg(t, bad) { var m = document.getElementById('erp-bk2-msg'); if (m) { m.textContent = t; m.className = 'erp-safe-line' + (bad ? ' erp-bad' : ''); } }
  box.addEventListener('click', function (e) {
    var id = e.target.id;
    if (id === 'erp-act-refresh') load();
    if (id === 'erp-bk2-save' || id === 'erp-bk2-clear') {
      var folder = id === 'erp-bk2-clear' ? '' : document.getElementById('erp-bk2-path').value;
      api('/api/backup-settings', { secondFolder: folder }).then(function () { load(); setTimeout(function () { msg(folder ? 'Saved. New backups are copied to this folder.' : 'Second folder switched off.'); }, 300); }).catch(function (x) { msg(x.message, true); });
    }
  });
  var nav = document.getElementById('setup-subnav');
  if (nav) nav.addEventListener('click', function (e) { if (e.target.closest('[data-sec=backup]')) load(); });
  setInterval(function () { if (!card.hidden && box.offsetParent !== null) load(); }, 60000);
})();
