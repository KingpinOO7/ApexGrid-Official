    (function () {
      /* ERP v02.1.2.0 - Auto Day/Night (Asia/Muscat), checked every second. Button cycles Auto > Day > Night. */
      const PREF_KEY = 'muscat_erp_theme_pref_v2';
      const SUNRISE = 6 * 60 + 30, SUNSET = 17 * 60 + 45;   // approximate, minutes after midnight
      const MODES = ['auto', 'system', 'light', 'dark']; // B 4.9.0: 'system' follows the phone or computer setting
      const LABEL = { auto: 'Auto', system: 'Phone setting', light: 'Day', dark: 'Night' };
      function readPref() { try { const v = localStorage.getItem(PREF_KEY); return MODES.includes(v) ? v : 'auto'; } catch (_e) { return 'auto'; } }
      function writePref(v) { try { localStorage.setItem(PREF_KEY, v); } catch (_e) {} }
      function muscatMinutes() {
        const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Muscat', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date());
        return (Number(p.find(x => x.type === 'hour').value) % 24) * 60 + Number(p.find(x => x.type === 'minute').value);
      }
      function bounds() { const p = window.MuscatERP && window.MuscatERP.PRAYER_TIMES; if (p) { const s = p.find(x => x.name === 'Sunrise'), m = p.find(x => x.name === 'Maghrib'); if (s && m && s.mins < m.mins) return [s.mins, m.mins]; } return [SUNRISE, SUNSET]; }
      function wantDark(pref) { if (pref === 'dark') return true; if (pref === 'light') return false; if (pref === 'system' && window.matchMedia) return window.matchMedia('(prefers-color-scheme: dark)').matches; const m = muscatMinutes(), b = bounds(); return m < b[0] || m >= b[1]; }
      let pref = readPref();
      const btn = document.getElementById('theme-toggle-btn');
      const sun = document.getElementById('theme-icon-sun');
      const moon = document.getElementById('theme-icon-moon');
      function syncUi() {
        const isDark = document.documentElement.classList.contains('dark');
        if (sun) sun.style.display = isDark ? 'block' : 'none';
        if (moon) moon.style.display = isDark ? 'none' : 'block';
        if (btn) { const t = 'Theme: ' + LABEL[pref] + (pref === 'auto' ? (isDark ? ' (Night now)' : ' (Day now)') : '') + ' - click to change'; btn.title = t; btn.setAttribute('aria-label', t); }
      }
      function apply(force) {
        const dark = wantDark(pref);
        const changed = dark !== document.documentElement.classList.contains('dark');
        if (changed) document.documentElement.classList.toggle('dark', dark);
        if (changed || force) {
          if (typeof window.__erpUpdateThreeTheme === 'function') window.__erpUpdateThreeTheme();
          if (typeof window.__erpRenderAll === 'function') window.__erpRenderAll();
        }
        syncUi();
      }
      apply(true);

      // Ensure MuscatERP initializes even when scripts load at bottom
      if (window.MuscatERP && window.__erpBridge && !window.MuscatERP.getLedger()) {
        window.MuscatERP.init(window.__erpBridge);
        if (typeof window.__erpRenderAll === 'function') window.__erpRenderAll();
      }

      setInterval(() => { if (pref === 'auto') apply(false); }, 1000);
      if (btn) {
        btn.addEventListener('click', () => {
          pref = MODES[(MODES.indexOf(pref) + 1) % MODES.length];
          writePref(pref);
          apply(true);
          if (window.__erpBridge && typeof window.__erpBridge.showToast === 'function') window.__erpBridge.showToast('Theme: ' + LABEL[pref]);
        });
      }
    })();
