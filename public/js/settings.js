/* settings.js - v4.3.0 (step 1.3: minimal settings accessor; the Setup tab sections arrive in 2.x)
 * ERPSettings.get(key, default) / set(key, value) / on(fn). For now values live in this browser only (localStorage);
 * step 2.2 moves them to the shared server store without changing this API.
 */
(function (global) {
  'use strict';
  var KEY = 'erp_settings_local_v1', subs = [];
  function read() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  global.ERPSettings = {
    get: function (k, d) { var v = read()[k]; return v === undefined ? d : v; },
    set: function (k, v) { var o = read(); o[k] = v; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode */ } subs.forEach(function (f) { try { f(k, v); } catch (e) { console.error(e); } }); },
    on: function (f) { subs.push(f); }
  };

  // Setup sub-pages: General | Backup (Backup is for the Owner only; the server rules are unchanged)
  function setupNav() {
    var nav = document.getElementById('setup-subnav'), card = document.getElementById('setup-backup-card'), panel = document.getElementById('tab-setup');
    if (!nav || !card || !panel) return;
    function show(sec) {
      nav.querySelectorAll('button').forEach(function (b) { b.classList.toggle('active', b.dataset.sec === sec); });
      [].forEach.call(panel.querySelectorAll(':scope > div > .glass-card'), function (c) { c.hidden = (sec === 'backup') !== (c === card); });
    }
    nav.addEventListener('click', function (e) { var b = e.target.closest('button[data-sec]'); if (b) show(b.dataset.sec); });
    function role(me) { // no sign-in (single-PC file mode): everyone is the owner
      var owner = !me || me.role === 'Owner'; nav.querySelector('[data-sec=backup]').hidden = !owner; if (!owner) show('general'); }
    document.addEventListener('erp-me', function (e) { role(e.detail); });
    role(window.ERPMe);
    show('general');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupNav); else setupNav();
})(window);
