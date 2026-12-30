/*
 * boot.js - starts Muscat ERP safely.
 *  1. Connects to the server and loads saved data BEFORE the app starts.
 *  2. Loads the app files in the right order (a failed file is reported, never a silent blank page).
 *  3. Shows a small status chip: where data is saved, and warns on conflicts or save errors.
 */
(function () {
  'use strict';

  var APP_FILES = [
    'js/work-status.js',      // B 4.10.0: ten work statuses and progress rules
    'js/bim3d-quality.js',    // B 4.8.0: GPU quality tiers, shadows, environment map
    'js/bim3d-realism.js',    // B 4.7.0: real detail on the project building, quiet neighbours
    'js/bim3d-env.js',        // 3D environment: sky, day/night, highway, mountains, crane
    'js/bim3d.js',            // Command Center 3D / 4D / 5D viewport engine
    'js/sidebar-nav.js',      // B 4.7.0: left-side Menu and Sign out buttons on the tab rail
    'js/import-preview.js',   // B 4.11.0: check an Excel file before importing it
    'js/smart-excel.js',      // B 4.6.0: reads any Excel template by its content
    'js/app-core.js',         // state, rendering, 3D, Google Sheets sync
    'js/accounting.js',       // OMR double-entry ledger engine
    'js/muscat-erp.js',       // ledger UI, extras, backup/restore, Excel importer glue
    'js/print-helper.js',     // A5 Payment Voucher / Material Requisition printing (public/forms templates)
    'js/overview-charts.js',  // dashboard overview charts
    'js/chart-lib.js',        // B 4.8.0: 24 chart types
    'js/cockpit.js',          // one-screen dashboard
    'js/gsheet-import.js',     // Google Sheet -> ERP database
    'js/data-manager.js',     // own data management, history, backups
    'js/team.js',             // buildings, users, task assignment
    'js/i18n-ar.js',          // Arabic translation layer
    'js/theme.js',            // Auto Day/Night theme
    'js/inventory-units.js',  // explicit unit conversions for the shared stock summary
    'js/bim-ops.js',          // 5D Accounts, Inventory stock, Data Sheet floor %, Command Center title
    'js/accounts-pro.js',     // full Accounts suite (receipts, journal, ledger, reports, bank reconciliation)
    'js/reset-requests.js',   // Admin banner: who asked for a password reset
    'js/inventory-pro.js',    // multi-item stock register
    'js/material-requisitions.js', // office multi-item requisition submission and approval
    'js/bim-builder.js',      // 2D -> 3D Builder (offline canvas vectorizer)
    'js/cc-intel.js',         // B 4.8.0: KPI cards, alerts, analytics studio, smart answers
    'js/apexgrid.js',         // Apexgrid voice and text assistant (Arabic + English)
    'js/workforce-assets.js'  // Workforce and owned/rented asset registers
  ];

  // ---------- status chip ----------
  var chip = null;
  function ensureChip() {
    if (chip) return chip;
    chip = document.createElement('div');
    chip.id = 'erp-storage-chip';
    chip.setAttribute('role', 'status');
    chip.setAttribute('translate', 'no');
    chip.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:99999;max-width:min(92vw,520px);' +
      'font:600 12px/1.4 system-ui,sans-serif;padding:6px 10px;border-radius:999px;color:#fff;' +
      'box-shadow:0 2px 10px rgba(0,0,0,.35);display:flex;gap:8px;align-items:center;opacity:.92';
    document.body.appendChild(chip);
    return chip;
  }
  function show(kind, text, withReload) {
    var c = ensureChip();
    c.style.background = kind === 'ok' ? '#0f766e' : kind === 'warn' ? '#b45309' : '#b42318';
    c.style.borderRadius = withReload ? '12px' : '999px';
    c.textContent = text;
    if (withReload) {
      var b = document.createElement('button');
      b.textContent = 'Reload';
      b.style.cssText = 'border:0;border-radius:8px;padding:3px 10px;font:inherit;cursor:pointer;background:#fff;color:#111';
      b.onclick = function () { location.reload(); };
      c.appendChild(b);
    }
    if (kind === 'ok') { clearTimeout(show._t); show._t = setTimeout(function () { if (chip) { chip.style.opacity = '0'; chip.style.pointerEvents = 'none'; } }, 4000); }
    else if (chip) { chip.style.opacity = '.95'; chip.style.pointerEvents = 'auto'; }
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = false;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Could not load ' + src)); };
      document.body.appendChild(s);
    });
  }

  function start() {
    ErpStore.on('status', function (e) {
      if (e.state === 'conflict') show('err', 'Saved data was changed in another window or tab. Reload to avoid losing work.', true);
      else if (e.state === 'error') show('err', 'Save problem: ' + (e.message || 'unknown error'));
      else if (e.state === 'server' && e.key) show('ok', 'Saved to server (' + e.key + ' v' + e.version + ')');
    });

    window.addEventListener('beforeunload', function (ev) {
      if (ErpStore.pending() > 0) { ev.preventDefault(); ev.returnValue = ''; }
    });

    return ERPAuth.gate().then(function () { return ErpStore.init(); }).then(function (mode) {
      if (mode === 'server') show('ok', 'Data is saved on the server (shared by every browser)');
      else show('warn', 'Browser-only mode: the server is not running. Data stays in this browser only.');
      return APP_FILES.reduce(function (p, f) { return p.then(function () { return loadScript(f); }); }, Promise.resolve());
    }).then(function () {
      window.__erpBooted = true;
    }).catch(function (err) {
      console.error('[boot]', err);
      show('err', 'Start-up problem: ' + err.message + '. Press Ctrl+F5. If it continues, restore a backup.');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
