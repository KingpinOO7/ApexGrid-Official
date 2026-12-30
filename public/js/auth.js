/* auth.js - sign in before any data is loaded. */
(function () {
  'use strict';
  const call = (url, body) => fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined)
    .then(r => r.json().catch(() => ({})).then(j => { if (!r.ok) throw new Error(j.error || 'Request failed (' + r.status + ')'); return j; }));
  function screen(setup, local) {
    return new Promise(() => {
      try { sessionStorage.removeItem('erp_boot_done'); } catch (e) { /* private mode */ }
      const d = document.createElement('div'); d.id = 'erp-login';
      const field = (id, label, type, ac, extra) => '<label>' + label + '<input id="' + id + '" type="' + type + '" required autocomplete="' + ac + '"' + (extra || '') + '></label>';
      const ic = p => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
      const hero = '<section class="lg-hero" aria-label="About ApexGrid"><img class="lg-mark" src="assets/apexgrid-icon.png" alt="ApexGrid logo" />' +
        '<h2 class="lg-title">ApexGrid</h2><p class="lg-tag">Construction ERP &amp; Live Progress Tracking</p>' +
        '<div class="lg-about"><h3>About ApexGrid</h3><p>ApexGrid is an enterprise construction ERP platform designed for seamless site management, financial tracking, and real-time project monitoring. Connect owners, engineers, and site teams with end-to-end operational visibility.</p>' +
        '<ul class="lg-points"><li>' + ic('<polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/>') + 'Live 3D / 4D / 5D Progress &amp; BIM Tracking</li><li>' + ic('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>') + 'Accounts, Vouchers &amp; Bank Reconciliation (OMR)</li><li>' + ic('<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>') + 'Site Stock, Material Inventory &amp; Requisitions</li><li>' + ic('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>') + 'Bilingual Collaboration (English &amp; Arabic)</li></ul></div>' +
        '<div class="lg-dev"><img src="assets/zak-corp-logo.jpg" alt="ZAK Corp" /><span>Developed by ZAK CORP. &bull; Muscat, Sultanate of Oman</span></div></section>';
      let mode = 'in';
      const render = () => {
        const forgot = mode === 'forgot';
        const fld = (id, label, type, ac, icon, extra, tail) => '<label for="' + id + '">' + label + '</label><div class="lg-input">' + icon + '<input id="' + id + '" type="' + type + '" required autocomplete="' + ac + '"' + (extra || '') + '>' + (tail || '') + '</div>';
        const uIc = ic('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>'), pIc = ic('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'), eye = '<button type="button" id="lg-show" class="lg-eye" aria-label="Show password" aria-pressed="false">' + ic('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>') + '</button>';
        let savedUser = ''; try { savedUser = localStorage.getItem('erp_remember_user') || ''; } catch (e) { /* ignore */ }
        d.innerHTML = hero + '<form class="lg-card"><div class="lg-brand">ZAK Corp. &bull; ApexGrid</div><h1>' + (setup ? 'Create the Admin account' : (forgot ? 'Forgot Password?' : 'Sign In')) + '</h1><p class="lg-sub">' + (forgot ? 'Type your username. The Admin will give you a temporary password.' : (setup ? 'First start: create the Admin account' : 'Access your Enterprise ERP Workspace')) + '</p>' +
          (setup && !local ? '<p>Open this page on the server computer (http://localhost:8080) to create the first account.</p>'
            : forgot ? fld('lg-user', 'Username / Email ID', 'text', 'username', uIc, ' placeholder="Username / Email ID"') + '<label for="lg-note">Message to the Admin (optional)</label><div class="lg-input"><input id="lg-note" type="text" maxlength="200" autocomplete="off" placeholder="Optional"></div>'
            : (setup ? fld('lg-name', 'Full name', 'text', 'name', uIc, ' placeholder="Full name"') : '') + fld('lg-user', 'Username / Email ID', 'text', 'username', uIc, ' placeholder="Username / Email ID" value="' + savedUser.replace(/[<>&"]/g, '') + '"') + fld('lg-pass', setup ? 'Password (8 characters or more)' : 'Password', 'password', setup ? 'new-password' : 'current-password', pIc, ' placeholder="Password" minlength="' + (setup ? 8 : 1) + '"', eye) +
              (setup ? fld('lg-pass2', 'Repeat the password', 'password', 'new-password', pIc, ' placeholder="Repeat the password"') : '<div class="lg-input"><input id="lg-code" type="text" inputmode="numeric" maxlength="7" autocomplete="one-time-code" aria-label="Two-step code" placeholder="Two-step code (only if turned on)"></div><div class="lg-row"><label class="lg-rem" for="lg-rem"><input id="lg-rem" type="checkbox"' + (savedUser ? ' checked' : '') + '> Remember me</label><button type="button" id="lg-switch" class="lg-link">Forgot Password?</button></div>')) +
          '<div id="lg-err" role="alert"></div><div id="lg-ok" role="status"></div><button id="lg-go">' + (setup ? 'Create account' : (forgot ? 'Send request to Admin' : 'Login to ERP Dashboard')) + '</button>' +
          (forgot ? '<button type="button" id="lg-switch" class="lg-link lg-back">&larr; Back to sign in</button>' : '') +
          '<button type="button" id="lg-install" class="lg-link lg-install" hidden>&#x2B07; Install ApexGrid app</button><p class="lg-secure">Secure sign-in &bull; your session is protected</p></form>';
        const sh = d.querySelector('#lg-show'); if (sh) sh.addEventListener('click', () => { const p = d.querySelector('#lg-pass'), on = p.type === 'password'; p.type = on ? 'text' : 'password'; sh.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        if (window.PWA) window.PWA.bindInstall(d.querySelector('#lg-install'));
        const sw = d.querySelector('#lg-switch'); if (sw) sw.addEventListener('click', () => { mode = forgot ? 'in' : 'forgot'; render(); });
        d.querySelector('form').addEventListener('submit', e => {
          e.preventDefault(); const v = id => (d.querySelector('#' + id) || {}).value, err = d.querySelector('#lg-err'), okEl = d.querySelector('#lg-ok'); err.textContent = ''; okEl.textContent = '';
          if (forgot) { call('/api/forgot', { username: v('lg-user'), note: v('lg-note') }).then(r => { okEl.textContent = r.message || 'Request sent.'; }).catch(x => { err.textContent = x.message; }); return; }
          if (setup && v('lg-pass') !== v('lg-pass2')) { err.textContent = 'The passwords do not match'; return; }
          call(setup ? '/api/setup' : '/api/login', { name: v('lg-name'), username: v('lg-user'), password: v('lg-pass'), code: v('lg-code') }).then(() => { try { const rem = d.querySelector('#lg-rem'); if (rem && rem.checked) localStorage.setItem('erp_remember_user', v('lg-user')); else localStorage.removeItem('erp_remember_user'); } catch (e) { /* ignore */ } location.reload(); }).catch(x => { err.textContent = x.message; });
        });
        const first = d.querySelector('#lg-user') || d.querySelector('#lg-name'); if (first) try { first.focus(); } catch (e) { /* ignore */ }
      };
      document.body.appendChild(d); render();
    });
  }
  function remembered() { try { return localStorage.getItem('erp_building'); } catch (e) { return null; } }
  window.ERPAuth = {
    call,
    gate() {
      if (location.protocol === 'file:') return Promise.resolve();
      return call('/api/me').then(me => {
        if (!me.auth) return;
        if (me.setup) return screen(true, me.local);
        if (!me.user) return screen(false);
        const open = me.buildings.filter(b => !b.archived);
        if (!open.length) return screen(false);
        const b = open.find(x => x.id === remembered()) || open[0];
        window.ERPUser = me.user; window.ERPBuilding = b.id; window.ERPBuildings = me.buildings;
        const role = me.user.role;
        if (role === 'Foreman') { location.replace('/field.html'); return new Promise(() => {}); }
        window.ErpStore.setScope(b.id, k => role !== 'Viewer' && (!/muscat_erp_ledger/.test(k) || role === 'Owner') && (k !== 'erp_company' || (role === 'Owner' && me.user.buildings === '*')));
      }, () => undefined);
    },
    choose(id) { try { localStorage.setItem('erp_building', id); } catch (e) { /* private window */ } return window.ErpStore.flush().then(() => location.reload()); }
  };
})();
