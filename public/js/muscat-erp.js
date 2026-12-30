/* ===== muscat-erp.js (inlined: single-file build) ===== */
/* muscat-erp.js — Muscat Construction ERP Core Modules (Offline-Ready, Additive Engine)
 * Integrates:
 *  - Step 1: OMR Double-Entry Ledger (accounting.js, integer baisa)
 *  - Step 2: Muscat Floor Data Model (G-F..PH, 23.52063° N, 58.50353° E)
 *  - Step 3: Live Asia/Muscat Prayer Time Clock (1s tick, 12H/24H)
 *  - Step 4: Schema-Validated JSON Backup & Restore
 *  - Step 5: BOM-Prefixed Ledger CSV Export (Arabic/Excel safe)
 *  - Step 7: Unified Persistent Save across all ERP tabs
 *  - Step 8: Live Floor Progress Sliders synced to 3D Twin & Floor Matrix
 *  - Step 9: View / Work / Approve Authority Matrix (5 roles)
 *  - ERP Modules: Accounts & Vouchers, Material Requisition & Letterhead Cloner,
 *                 Supervisor Sign-Offs, Compliance (PACDA/Municipality/Lifting),
 *                 Mandatory-Photo Site Check-In Vault, Editable Project Setup
 */
(function (global) {
  'use strict';

  const ERP_STORAGE_KEY = 'muscat_erp_state_v1';
  const LEDGER_STORAGE_KEY = 'muscat_erp_ledger_v1';

  // Live A5 MR preview: cache the template HTML, re-fill the iframe on every render.
  let a5MrTemplate = null; // cached template string
  let a5MrLoading = false;
  function updateA5Preview() {
    const frame = document.getElementById('erp-a5-preview-frame');
    if (!frame || !global.PrintHelper || typeof global.PrintHelper.fillRequisition !== 'function') return;
    const pd = (bridge && bridge.getState().data.projectDetails) || {};
    const extra = { project: pd.projectName || '', requestedBy: who() };
    const apply = (html) => {
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        doc.open();
        doc.write(html);
        doc.close();
        global.PrintHelper.fillRequisition(doc, erpExtras.requisition, extra);
      } catch (e) { /* iframe not ready yet; next render retries */ }
    };
    if (a5MrTemplate) { apply(a5MrTemplate); return; }
    if (a5MrLoading) return;
    a5MrLoading = true;
    fetch('/forms/material-requisition.html')
      .then(r => r.text())
      .then(html => { a5MrTemplate = html; a5MrLoading = false; apply(html); })
      .catch(() => { a5MrLoading = false; });
  }

  // Step 2: Standardized Muscat Floor & Coordinate Model
  // No project-specific floors, unit counts or progress are preloaded on a fresh install.
  // This model is populated only from project data entered or imported by the user.
  const MUSCAT_DATA = { coords: { lat: null, lng: null, timezone: 'Asia/Muscat' }, floors: [] };

  // Step 3: Muscat Prayer Markers
  const PRAYER_TIMES = [
    { name: 'Fajr', time: '05:10', mins: 310 }, { name: 'Sunrise', time: '06:30', mins: 390 },
    { name: 'Dhuhr', time: '12:00', mins: 720 }, { name: 'Asr', time: '15:04', mins: 904 },
    { name: 'Maghrib', time: '17:24', mins: 1044 }, { name: 'Isha', time: '18:39', mins: 1119 }
  ];
  let prayerDay = '';
  function refreshPrayerTimes(now) {   // approximate solar calculation for Muscat (Fajr/Isha 18 deg, Asr standard), +-3 min
    const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Muscat' }).format(now);
    if (key === prayerDay) return;
    try {
      const ymd = key.split('-').map(Number), LAT = 23.588, LON = 58.383, TZ = 4, R = Math.PI / 180;
      const d = Date.UTC(ymd[0], ymd[1] - 1, ymd[2], 12) / 86400000 + 2440587.5 - LON / 360 - 2451545.0;
      const g = (357.529 + 0.98560028 * d) % 360, q = (280.459 + 0.98564736 * d) % 360;
      const L = (q + 1.915 * Math.sin(g * R) + 0.020 * Math.sin(2 * g * R)) % 360, e = 23.439 - 0.00000036 * d;
      const ra = (((Math.atan2(Math.cos(e * R) * Math.sin(L * R), Math.cos(L * R)) / R / 15) % 24) + 24) % 24;
      const decl = Math.asin(Math.sin(e * R) * Math.sin(L * R)), eqt = q / 15 - ra;
      const mid = (((12 - eqt) % 24) + 24) % 24 + (TZ - LON / 15);
      const at = (ang, sgn) => { const c = (-Math.sin(ang * R) - Math.sin(decl) * Math.sin(LAT * R)) / (Math.cos(decl) * Math.cos(LAT * R)); return mid + sgn * Math.acos(Math.max(-1, Math.min(1, c))) / R / 15; };
      const asrAng = -Math.atan(1 / (1 + Math.tan(Math.abs(LAT * R - decl)))) / R;
      const val = { Fajr: at(18, -1), Sunrise: at(0.833, -1), Dhuhr: mid + 1 / 60, Asr: at(asrAng, 1), Maghrib: at(0.833, 1), Isha: at(18, 1) };
      PRAYER_TIMES.forEach(p => { const m = Math.round((((val[p.name] % 24) + 24) % 24) * 60); p.mins = m; p.time = String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); });
      prayerDay = key;
    } catch (_e) { /* keep previous times */ }
  }

  // Step 9: View / Work / Approve Authority Matrix
  const ROLES = ['Owner', 'Site Engineer', 'QA/QC', 'Storekeeper', 'Viewer', 'Foreman'];
  const AUTHORITY_MATRIX = {
    'Owner': {
      floors: ['view', 'work', 'approve'],
      accounts: ['view', 'work', 'approve'],
      procurement: ['view', 'work', 'approve'],
      compliance: ['view', 'work', 'approve'],
      setup: ['view', 'work', 'approve'],
      datasheet: ['view', 'work', 'approve']
    },
    'Site Engineer': {
      floors: ['view', 'work', 'approve'],
      accounts: ['view'],
      procurement: ['view', 'work'],
      compliance: ['view', 'work'],
      setup: ['view'],
      datasheet: ['view', 'work']
    },
    'QA/QC': {
      floors: ['view', 'work', 'approve'],
      accounts: ['view'],
      procurement: ['view'],
      compliance: ['view', 'work', 'approve'],
      setup: ['view'],
      datasheet: ['view', 'work']
    },
    'Storekeeper': {
      floors: ['view'],
      accounts: ['view'],
      procurement: ['view', 'work'],
      compliance: ['view'],
      setup: ['view'],
      datasheet: ['view', 'work']
    },
    'Foreman': {
      floors: ['view', 'work'],
      accounts: [],
      procurement: [],
      compliance: [],
      setup: [],
      datasheet: []
    },
    'Viewer': {
      floors: ['view'],
      accounts: ['view'],
      procurement: ['view'],
      compliance: ['view'],
      setup: ['view'],
      datasheet: ['view']
    }
  };

  let erpLedger = null;
  let bridge = null;
  let clockTimer = null;
  let autoSaveTimer = null;

  const erpExtras = {
    role: 'Owner',
    use24H: false, // 12-hour clock by default; the Setup page can switch to 24-hour
    isRtl: false,
    budgetOMR: 0,
    coords: '',
    siteInCharge: '',
    signOffs: [],
    compliance: [],
    workforce: [],
    requisition: { mrNo: '', item: '', qty: '', items: [], floor: '', letterheadImg: '' },
    gallery: [],
    lastSavedAt: ''
  };

  function esc(val) {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(msg) {
    if (bridge && typeof bridge.showToast === 'function') {
      bridge.showToast(msg);
      return;
    }
    const el = document.getElementById('toast');
    if (el) {
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(toast._t);
      toast._t = setTimeout(() => el.classList.remove('show'), 3200);
    }
  }

  // Step 1: Initialize OMR Double-Entry Ledger
  function seedDefaultLedger(ledger) {
    if (ledger.vouchers.length > 0) return;
    return; // B 4.5.22: no sample vouchers on a fresh install (client rule: no demo data)
    try {
      ledger.createVoucher({
        no: 'PV-2026-001',
        date: '2026-11-10',
        payee: 'Oman Steel & Rebar Co.',
        category: 'SUPPLIER',
        mode: 'BANK_TRANSFER',
        gross: 142000,
        vat: false,
        retentionPct: 0,
        refNo: 'INV-OSR-410'
      });
      ledger.approve('PV-2026-001', '2026-11-11');
      ledger.pay('PV-2026-001', '2026-11-12');

      ledger.createVoucher({
        no: 'PV-2026-002',
        date: '2026-11-18',
        payee: 'Al-Batinah Civil Works',
        category: 'CONTRACTOR_CIVIL',
        mode: 'BANK_TRANSFER',
        gross: 120000,
        vat: true,
        retentionPct: 5,
        refNo: 'IPC-04'
      });
      ledger.approve('PV-2026-002', '2026-11-19');
      ledger.pay('PV-2026-002', '2026-11-20');

      ledger.createVoucher({
        no: 'PV-2026-003',
        date: '2026-11-25',
        payee: 'Salaried MEP & Masonry Payroll',
        category: 'SALARIED_PAYROLL',
        mode: 'BANK_TRANSFER',
        gross: 52000,
        vat: false,
        retentionPct: 0,
        refNo: 'PAY-NOV-26'
      });
      ledger.approve('PV-2026-003', '2026-11-26');
    } catch (_err) {
      // Keep safe empty ledger if seed fails
    }
  }

  function initLedger() {
    if (typeof global.Ledger === 'undefined') return null;
    try {
      const raw = ErpKV.getItem(LEDGER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        erpLedger = new global.Ledger(parsed);
      } else {
        erpLedger = new global.Ledger({});
        seedDefaultLedger(erpLedger);
        saveLedger();
      }
    } catch (_e) {
      erpLedger = new global.Ledger({});
      seedDefaultLedger(erpLedger);
    }
    return erpLedger;
  }

  function saveLedger() {
    if (!erpLedger) return false;
    try {
      ErpKV.setItem(LEDGER_STORAGE_KEY, JSON.stringify({
        entries: erpLedger.entries,
        vouchers: erpLedger.vouchers
      }));
      return true;
    } catch (_e) {
      return false;
    }
  }

  const who = () => global.ERPUser ? `${global.ERPUser.name} (${global.ERPUser.role})` : erpExtras.role;

  // Step 9: Authority check
  function canPerform(moduleKey, actionLevel, silent = false) {
    const role = erpExtras.role || 'Viewer';
    const perms = (AUTHORITY_MATRIX[role] && AUTHORITY_MATRIX[role][moduleKey]) || ['view'];
    let allowed = perms.includes(actionLevel);
    const eu = global.ERPUser; // per-user feature list set by the Admin (screen level; the server also treats a user with no edit feature as read-only)
    if (eu && Array.isArray(eu.features) && eu.role !== 'Owner') allowed = actionLevel === 'view' || eu.features.includes(moduleKey + '.' + actionLevel);
    if (!allowed && !silent) {
      toast(`Access denied for "${role}": requires "${actionLevel}" permission on ${moduleKey}.`);
    }
    return allowed;
  }

  // Step 7: Unified Save / Load across all screens
  function saveAll(silent = false, force = false) {
    if (!bridge) return false;
    if (silent && !force && !autoSaveOn()) return false;   // Auto-save off: only the Save button, logout, building switch and backups save
    const st = bridge.getState();
    const payload = {
      schemaVersion: 2,
      savedAt: new Date().toISOString(),
      selectedFloorKey: st.selectedFloorKey,
      projectData: st.data,
      erpExtras: {
        role: erpExtras.role,
        use24H: erpExtras.use24H,
        isRtl: erpExtras.isRtl,
        budgetOMR: erpExtras.budgetOMR,
        coords: erpExtras.coords,
        siteInCharge: erpExtras.siteInCharge,
        signOffs: erpExtras.signOffs,
        compliance: erpExtras.compliance,
        workforce: erpExtras.workforce,
        requisition: erpExtras.requisition,
        gallery: erpExtras.gallery
      }
    };
    try {
      const same = p => { const o = JSON.parse(JSON.stringify(p)); delete o.savedAt; delete o.selectedFloorKey; if (o.erpExtras) delete o.erpExtras.role; const sort = v => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((a, k) => { a[k] = sort(v[k]); return a; }, {}) : v; return JSON.stringify(sort(o)); };
      let before = '';
      try { before = same(JSON.parse(ErpKV.getItem(ERP_STORAGE_KEY))); } catch (_e) { before = ''; }
      if (before !== same(payload)) ErpKV.setItem(ERP_STORAGE_KEY, JSON.stringify(payload));
      saveLedger();
      erpExtras.lastSavedAt = new Date().toLocaleTimeString('en-US', { timeZone: 'Asia/Muscat', hour12: !erpExtras.use24H });
      updateSaveBadge();
      if (!silent) toast(`Saved all ERP modules (${erpExtras.lastSavedAt} GST)`);
      return true;
    } catch (_e) {
      toast('Storage limit reached — export JSON backup to avoid losing media/data.');
      return false;
    }
  }

  function loadSavedState() {
    if (!bridge) return;
    try {
      const raw = ErpKV.getItem(ERP_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.projectData && Array.isArray(parsed.projectData.stage1Floors)) {
        bridge.setData(parsed.projectData, parsed.selectedFloorKey);
      }
      if (parsed && parsed.erpExtras) {
        Object.assign(erpExtras, sanitizeExtras(parsed.erpExtras, true));
        if (global.ERPUser) erpExtras.role = global.ERPUser.role;
      }
    } catch (_e) {
      // Ignore malformed stored state and use baseline
    }
  }

  // Step 1.2: the Save button never shows a clock. It says "Auto-save on/off" (plus a tick after a save); the time is in the hover text only.
  let saveFailed = false;
  if (global.ErpStore && global.ErpStore.on) global.ErpStore.on('status', (e) => { if (e.state === 'error' || e.state === 'conflict') { saveFailed = true; updateSaveBadge(); } else if (e.state === 'server') { saveFailed = false; updateSaveBadge(); } });
  function autoSaveOn() { return !(global.ERPSettings && global.ERPSettings.get('autoSave', true) === false); }
  function updateSaveBadge(state) {
    const el = document.getElementById('erp-save-status');
    if (!el) return;
    const on = autoSaveOn();
    const t = (s) => (global.ERPi18n && global.ERPi18n.active && global.ERPi18n.tr && global.ERPi18n.tr(s)) || s;
    el.classList.toggle('off', !on);
    el.classList.toggle('saving', state === 'saving');
    el.classList.toggle('failed', saveFailed);
    el.textContent = saveFailed ? t('Save failed') : state === 'saving' ? t('Saving…') : (on ? t('Auto-save on') : t('Auto-save off'));
    if (state !== 'saving' && !saveFailed && erpExtras.lastSavedAt && on) {
      const tick = document.createElement('span'); tick.className = 'tick'; tick.textContent = '✓'; tick.setAttribute('aria-label', 'Saved'); el.appendChild(tick);
    }
    const btn = document.getElementById('erp-save-btn');
    if (btn) btn.title = (erpExtras.lastSavedAt ? `Last saved ${erpExtras.lastSavedAt} GST. ` : '') + 'Save all ERP modules now';
    const sw = document.getElementById('setup-autosave');
    if (sw) sw.checked = on;
  }

  // Step 1.3: auto-save 2 seconds after the last edit (and the existing 30 s safety save). Off when the Auto-save switch is off or the role is Viewer.
  let quietTimer = null;
  function scheduleAutoSave() {
    if (!autoSaveOn() || erpExtras.role === 'Viewer' || !bridge) return;
    updateSaveBadge('saving');
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => { saveAll(true); }, 2000);
  }
  function initAutoSave() {
    const ignore = (e) => !e.target || !e.target.closest || e.target.closest('#erp-login, #setup-autosave, .no-autosave');
    ['input', 'change'].forEach(ev => document.addEventListener(ev, (e) => { if (!ignore(e)) scheduleAutoSave(); }, true));
    document.getElementById('setup-autosave')?.addEventListener('change', (e) => {
      if (global.ERPSettings) global.ERPSettings.set('autoSave', !!e.target.checked);
      clearTimeout(quietTimer);
      updateSaveBadge();
      toast(e.target.checked ? 'Auto-save is on.' : 'Auto-save is off. Use the Save button.');
    });
    updateSaveBadge();
  }

  // Step 4: JSON Backup & Strict Validation Restore
  function exportBackupJSON() {
    if (!bridge) return;
    const st = bridge.getState();
    const snapshot = {
      schemaVersion: 2,
      app: 'Muscat Construction ERP',
      timestamp: new Date().toISOString(),
      selectedFloorKey: st.selectedFloorKey,
      projectData: st.data,
      ledgerData: erpLedger ? { entries: erpLedger.entries, vouchers: erpLedger.vouchers } : { entries: [], vouchers: [] },
      erpExtras: { ...erpExtras },
      muscatModel: MUSCAT_DATA
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Muscat_ERP_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Downloaded validated JSON ERP backup.');
  }

  function validateBackupObject(obj) {
    if (!obj || typeof obj !== 'object') return 'Backup is not a valid JSON object.';
    if (typeof obj.schemaVersion !== 'number' || !obj.timestamp) return 'Missing schemaVersion or timestamp.';
    const pd = obj.projectData;
    if (!pd || !Array.isArray(pd.stage1Floors) || !Array.isArray(pd.stage2Floors)) {
      return 'Invalid or missing floor progress arrays.';
    }
    if (!obj.ledgerData || !Array.isArray(obj.ledgerData.vouchers) || !Array.isArray(obj.ledgerData.entries)) {
      return 'Invalid or missing ledger data.';
    }
    try {
      const testLedger = new global.Ledger(obj.ledgerData);
      const tb = testLedger.trialBalance();
      if (!tb || typeof tb.balanced !== 'boolean') return 'Ledger integrity check failed.';
    } catch (err) {
      return `Ledger validation failed: ${err.message}`;
    }
    return null;
  }

  function sanitizeExtras(src, keepRole) {
    const out = Object.assign({}, src);
    if (!keepRole) delete out.role;          // a backup file must not change who is logged in
    const okSrc = s => typeof s === 'string' && /^data:(image\/(png|jpe?g|gif|webp)|video\/(mp4|webm|quicktime));base64,[A-Za-z0-9+\/=]*$/.test(s);
    if (Array.isArray(out.gallery)) out.gallery = out.gallery.filter(g => g && okSrc(g.src));
    if (out.requisition && typeof out.requisition === 'object') {
      out.requisition = Object.assign({}, out.requisition);
      if (out.requisition.letterheadImg && !okSrc(out.requisition.letterheadImg)) out.requisition.letterheadImg = '';
    }
    return out;
  }

  function importBackupJSON(file) {
    if (!canPerform('setup', 'work')) return;
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const obj = JSON.parse(ev.target.result);
        const errMsg = validateBackupObject(obj);
        if (errMsg) {
          toast(`Backup rejected: ${errMsg}`);
          return;
        }
        const newLedger = new global.Ledger(obj.ledgerData);
        if (!newLedger.trialBalance().balanced) { toast('Backup rejected: ledger is not balanced.'); return; }
        erpLedger = newLedger;
        saveLedger();
        if (obj.erpExtras) Object.assign(erpExtras, sanitizeExtras(obj.erpExtras, false));
        bridge.setData(obj.projectData, obj.selectedFloorKey);
        syncMuscatModelFromProjectData();
        saveAll(true);
        renderAllErpModules();
        bridge.renderAll();
        toast('Backup validated and restored successfully.');
      } catch (_err) {
        toast('Corrupt JSON backup file rejected — existing data preserved.');
      }
    };
    reader.readAsText(file);
  }

  // Step 5: CSV Export from Ledger (UTF-8 BOM)
  function exportLedgerCSV() {
    if (!erpLedger) {
      toast('Accounting Ledger is not initialized.');
      return;
    }
    const csv = erpLedger.toCSV();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Muscat_ERP_Ledger_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Exported Ledger CSV with UTF-8 BOM.');
  }

  // Step 2 Sync: Keep MUSCAT_DATA in sync with active stage1Floors / stage2Floors
  function floorCodeToKey(code) {
    if (code === 'G-F') return 'GROUND FLOOR';
    if (code === 'PH') return 'FLOOR 8';
    const m = String(code).match(/^(\d+)-F$/);
    return m ? `FLOOR ${m[1]}` : code;
  }

  function syncMuscatModelFromProjectData() {
    if (!bridge) return;
    const d = bridge.getState().data;
    const units = f => [...new Set((d.flatReport || []).filter(r => String(r.floor).toUpperCase() === f.key).map(r => r.flat).filter(Boolean))];
    MUSCAT_DATA.floors.length = 0;
    (d.stage1Floors || []).forEach(f => MUSCAT_DATA.floors.push({ code: f.key === 'GROUND FLOOR' ? 'G-F' : f.key.replace('FLOOR ', '') + '-F', name: f.key, units: units(f), civil: 0, elec: 0, finish: 0, fire: 0, lifting: 0 }));
    MUSCAT_DATA.floors.forEach(mf => {
      const key = floorCodeToKey(mf.code);
      const s1 = (d.stage1Floors || []).find(f => f.key === key);
      const s2 = (d.stage2Floors || []).find(f => f.key === key);
      if (s1) mf.civil = s1.overall;
      if (s2) {
        mf.finish = s2.overall;
        const elecTasks = s2.tasks.filter(t => /elec/i.test(t.work));
        if (elecTasks.length) {
          mf.elec = Math.round((elecTasks.reduce((a, b) => a + b.progress, 0) / elecTasks.length) * 10) / 10;
        }
      }
    });
  }

  // Step 3: Live Muscat Prayer Clock
  function startPrayerClock() {
    if (clockTimer) clearInterval(clockTimer);
    function tick() {
      const now = new Date();
      refreshPrayerTimes(now);
      const timeStr = now.toLocaleTimeString('en-US', {
        timeZone: 'Asia/Muscat',
        hour12: !erpExtras.use24H,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Muscat',
        hour: 'numeric',
        minute: 'numeric',
        hour12: false
      }).formatToParts(now);
      const hh = Number(parts.find(p => p.type === 'hour').value);
      const mm = Number(parts.find(p => p.type === 'minute').value);
      const curMins = hh * 60 + mm;
      const nextP = PRAYER_TIMES.find(p => p.mins > curMins) || PRAYER_TIMES[0];

      const clockEl = document.getElementById('muscat-clock-text');
      const prayerEl = document.getElementById('muscat-next-prayer');
      if (clockEl) clockEl.textContent = `${timeStr} GST`;
      if (prayerEl) prayerEl.textContent = `${nextP.name} ${nextP.time}`;
    }
    tick();
    clockTimer = setInterval(tick, 1000);
  }

  // Step 8: Live Floor Progress Sliders (updates stage1Floors / stage2Floors & 3D Twin)
  function applyStageProgressToFloor(floorKey, stageType, targetPct) {
    if (!canPerform('floors', 'work')) {
      renderDashboardSliders();
      renderFloorsTabSliders();
      return;
    }
    const pct = Math.max(0, Math.min(100, Math.round(Number(targetPct) || 0)));
    const st = bridge.getState();
    const list = stageType === 'stage1' ? (st.data.stage1Floors || []) : (st.data.stage2Floors || []);
    const floorObj = list.find(f => f.key === floorKey);
    if (!floorObj) return;

    floorObj.overall = pct;
    const n = floorObj.tasks.length;
    if (n > 0) {
      // Keep each task's own progress: add to the earliest unfinished tasks, or remove from the latest ones
      let diff = pct * n - floorObj.tasks.reduce((a, t) => a + (Number(t.progress) || 0), 0);
      const seq = diff >= 0 ? floorObj.tasks : floorObj.tasks.slice().reverse();
      seq.forEach(t => {
        if (t.status === 'Cancelled') return; // B 4.10.0
        const cur = Number(t.progress) || 0;
        const step = diff >= 0 ? Math.min(100 - cur, diff) : -Math.min(cur, -diff);
        if (step !== 0) {
          t.progress = Math.round((cur + step) * 10) / 10; diff -= step;
          t.status = window.ApexStatus.statusFor(t.progress, t.status); // B 4.10.0
        }
      });
      floorObj.overall = window.ApexStatus.overall(floorObj.tasks);
    }

    syncMuscatModelFromProjectData();
    bridge.refreshFromEdit();
    saveAll(true);
  }

  function renderDashboardSliders() {
    const host = document.getElementById('erp-live-sliders-box');
    if (!host || !bridge) return;
    const st = bridge.getState();
    const key = st.selectedFloorKey;
    const s1 = (st.data.stage1Floors || []).find(f => f.key === key);
    const s2 = (st.data.stage2Floors || []).find(f => f.key === key);
    const s1Val = s1 ? s1.overall : 0;
    const s2Val = s2 ? s2.overall : 0;
    const disabled = !canPerform('floors', 'work', true);

    const existingS1 = document.getElementById('dash-s1-slider');
    const existingS2 = document.getElementById('dash-s2-slider');
    if (existingS1 && existingS2 && host.dataset.built === '1') {
      host.dataset.floorKey = key;
      existingS1.disabled = disabled;
      existingS2.disabled = disabled;
      if (document.activeElement !== existingS1) {
        existingS1.value = String(s1Val);
        const v1 = document.getElementById('dash-s1-val');
        if (v1) v1.textContent = `${s1Val}%`;
      }
      if (document.activeElement !== existingS2) {
        existingS2.value = String(s2Val);
        const v2 = document.getElementById('dash-s2-val');
        if (v2) v2.textContent = `${s2Val}%`;
      }
      return;
    }

    host.dataset.built = '1';
    host.dataset.floorKey = key;
    host.innerHTML = `
      <div class="erp-slider-row">
        <label class="erp-slider-lbl" for="dash-s1-slider">Stage 1 Civil</label>
        <input type="range" id="dash-s1-slider" class="explode-range" min="0" max="100" value="${s1Val}" ${disabled ? 'disabled' : ''} />
        <span class="mono erp-slider-val" id="dash-s1-val">${s1Val}%</span>
      </div>
      <div class="erp-slider-row">
        <label class="erp-slider-lbl" for="dash-s2-slider">Stage 2 Finish</label>
        <input type="range" id="dash-s2-slider" class="explode-range" min="0" max="100" value="${s2Val}" ${disabled ? 'disabled' : ''} />
        <span class="mono erp-slider-val" id="dash-s2-val">${s2Val}%</span>
      </div>
    `;

    const s1Inp = document.getElementById('dash-s1-slider');
    const s2Inp = document.getElementById('dash-s2-slider');
    if (s1Inp) {
      s1Inp.addEventListener('input', (e) => {
        const v = Number(e.target.value);
        document.getElementById('dash-s1-val').textContent = `${v}%`;
        applyStageProgressToFloor(host.dataset.floorKey || bridge.getState().selectedFloorKey, 'stage1', v);
      });
    }
    if (s2Inp) {
      s2Inp.addEventListener('input', (e) => {
        const v = Number(e.target.value);
        document.getElementById('dash-s2-val').textContent = `${v}%`;
        applyStageProgressToFloor(host.dataset.floorKey || bridge.getState().selectedFloorKey, 'stage2', v);
      });
    }
  }

  function renderFloorsTabSliders() {
    const host = document.getElementById('floors-erp-sliders');
    if (!host || !bridge) return;
    const st = bridge.getState();
    const key = st.selectedFloorKey;
    const s1 = (st.data.stage1Floors || []).find(f => f.key === key);
    const s2 = (st.data.stage2Floors || []).find(f => f.key === key);
    const muscatFloor = MUSCAT_DATA.floors.find(mf => floorCodeToKey(mf.code) === key);
    const s1Val = s1 ? s1.overall : 0;
    const s2Val = s2 ? s2.overall : 0;
    const disabled = !canPerform('floors', 'work', true);

    const existingS1 = document.getElementById('flr-s1-slider');
    const existingS2 = document.getElementById('flr-s2-slider');
    if (existingS1 && existingS2 && host.dataset.built === '1') {
      host.dataset.floorKey = key;
      existingS1.disabled = disabled;
      existingS2.disabled = disabled;
      if (document.activeElement !== existingS1) {
        existingS1.value = String(s1Val);
        const v1 = document.getElementById('flr-s1-val');
        if (v1) v1.textContent = `${s1Val}%`;
      }
      if (document.activeElement !== existingS2) {
        existingS2.value = String(s2Val);
        const v2 = document.getElementById('flr-s2-val');
        if (v2) v2.textContent = `${s2Val}%`;
      }
      const metaEl = document.getElementById('flr-slider-unit-meta');
      const unitsEl = document.getElementById('flr-slider-unit-list');
      if (metaEl) metaEl.textContent = muscatFloor ? `${muscatFloor.code} · ${muscatFloor.units.length} units` : '';
      if (unitsEl) unitsEl.textContent = muscatFloor ? `Units: ${muscatFloor.units.join(', ')}` : '';
      return;
    }

    host.dataset.built = '1';
    host.dataset.floorKey = key;
    host.innerHTML = `
      <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border-hairline);display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:0.78rem;font-weight:700;">Live 3D Floor Sliders</span>
          <span id="flr-slider-unit-meta" class="mono" style="font-size:0.70rem;color:var(--text-muted);">${muscatFloor ? esc(muscatFloor.code) + ' · ' + muscatFloor.units.length + ' units' : ''}</span>
        </div>
        <div class="erp-slider-row">
          <label class="erp-slider-lbl" for="flr-s1-slider">Civil</label>
          <input type="range" id="flr-s1-slider" class="explode-range" min="0" max="100" value="${s1Val}" ${disabled ? 'disabled' : ''} />
          <span class="mono erp-slider-val" id="flr-s1-val">${s1Val}%</span>
        </div>
        <div class="erp-slider-row">
          <label class="erp-slider-lbl" for="flr-s2-slider">Finish</label>
          <input type="range" id="flr-s2-slider" class="explode-range" min="0" max="100" value="${s2Val}" ${disabled ? 'disabled' : ''} />
          <span class="mono erp-slider-val" id="flr-s2-val">${s2Val}%</span>
        </div>
        <div id="flr-slider-unit-list" class="mono" style="font-size:0.70rem;color:var(--text-muted);">${muscatFloor ? 'Units: ' + esc(muscatFloor.units.join(', ')) : ''}</div>
      </div>
    `;

    document.getElementById('flr-s1-slider')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      document.getElementById('flr-s1-val').textContent = `${v}%`;
      applyStageProgressToFloor(host.dataset.floorKey || bridge.getState().selectedFloorKey, 'stage1', v);
    });
    document.getElementById('flr-s2-slider')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      document.getElementById('flr-s2-val').textContent = `${v}%`;
      applyStageProgressToFloor(host.dataset.floorKey || bridge.getState().selectedFloorKey, 'stage2', v);
    });
  }

  // Accounts & OMR Double-Entry Tab Renderer
  function renderAccountsTab() {
    setTimeout(() => document.dispatchEvent(new Event('erp-accounts-rendered')), 0);   // v4.5.2: lets the 5D panel refresh
    const kpiHost = document.getElementById('acc-kpi-grid');
    const tbody = document.getElementById('acc-voucher-tbody');
    const tbBody = document.getElementById('acc-tb-tbody');
    const tbStatus = document.getElementById('acc-tb-status');
    const noInp = document.getElementById('acc-v-no');
    if (!kpiHost || !erpLedger) return;

    const ov = erpLedger.overview(erpExtras.budgetOMR || 0);
    const kpis = [
      { label: 'Approved Budget (OMR)', val: ov.budget, color: 'var(--text-primary)' },
      { label: 'Total Spent / Expensed', val: ov.spent, color: 'var(--accent-cyan)' },
      { label: 'Cash / Bank Paid', val: ov.paid, color: 'var(--accent-blue)' },
      { label: 'Pending Payable (AP)', val: ov.pending, color: 'var(--status-warn)' },
      { label: 'Retention Payable', val: ov.retention, color: 'var(--accent-teal)' },
      { label: 'Remaining Balance', val: ov.balance, color: Number(ov.balance) >= 0 ? 'var(--status-done)' : 'var(--status-danger)' }
    ];

    kpiHost.innerHTML = kpis.map(k => `
      <div class="kv-item">
        <div class="kv-k">${esc(k.label)}</div>
        <div class="kv-v mono" style="font-size:1.15rem;color:${k.color};">${Number(k.val).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</div>
      </div>
    `).join('');

    if (noInp && !noInp.value) {
      noInp.value = `PV-2026-${String(erpLedger.vouchers.length + 1).padStart(3, '0')}`;
    }

    const canApprove = canPerform('accounts', 'approve', true);

    const VB = v => `<button type="button" class="seg-btn" data-v-print="${esc(v.no)}">Print</button> <button type="button" class="seg-btn" data-v-void="${esc(v.no)}">Void</button>`;
    tbody.innerHTML = erpLedger.vouchers.slice().reverse().map(v => {
      const statusCls = v.status === 'PAID' ? 'status-text-done' : (v.status === 'APPROVED' ? 'status-text-prog' : (v.status === 'VOID' ? 'status-text-danger' : 'status-text-warn'));
      let actionHtml = `<button type="button" class="seg-btn" data-v-print="${esc(v.no)}">Print</button> <span class="mono" style="color:var(--text-muted);font-size:0.72rem;">Settled</span>`;
      if (v.status === 'PENDING') {
        actionHtml = `<button type="button" class="seg-btn" data-v-approve="${esc(v.no)}" ${canApprove ? '' : 'title="Requires Approver role"'}>Approve</button> ${VB(v)}`;
      } else if (v.status === 'APPROVED') {
        actionHtml = `<button type="button" class="seg-btn" data-v-pay="${esc(v.no)}" ${canApprove ? '' : 'title="Requires Approver role"'}>Pay</button> ${VB(v)}`;
      }
      if (v.status === 'VOID') actionHtml = '<span class="mono" style="color:var(--text-muted);font-size:0.72rem;">Voided</span>';
      return `
        <tr>
          <td class="mono" style="font-weight:600;">${esc(v.no)}</td>
          <td class="mono">${esc(v.date)}</td>
          <td>${esc(v.payee)}</td>
          <td>${esc(v.category)}</td>
          <td>${esc(v.mode)}</td>
          <td class="num">${global.toOMR(v.gross)}</td>
          <td class="num">${global.toOMR(v.vat)}</td>
          <td class="num">${global.toOMR(v.retention)}</td>
          <td class="num" style="font-weight:700;">${global.toOMR(v.net)}</td>
          <td class="${statusCls}">${esc(v.status)}</td>
          <td>${actionHtml}</td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="11" class="empty-state">No vouchers posted yet.</td></tr>';

    tbody.querySelectorAll('[data-v-print]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!window.PrintHelper) return;
        const no = btn.getAttribute('data-v-print');
        const voucher = erpLedger.vouchers.find(v => v.no === no);
        if (!voucher) return;
        const pd = (bridge && bridge.getState().data.projectDetails) || {};
        PrintHelper.printVoucher(voucher, {
          project: pd.projectName || '',
          contact: pd.phone || pd.mobile || '',
          preparedBy: who()
        });
      });
    });

    tbody.querySelectorAll('[data-v-approve]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!canPerform('accounts', 'approve')) return;
        const no = btn.getAttribute('data-v-approve');
        try {
          const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' });
          erpLedger.approve(no, today, who());
          saveAll(true);
          renderAccountsTab();
          toast(`Voucher ${no} approved & posted to General Ledger.`);
        } catch (err) {
          toast(err.message);
        }
      });
    });

    tbody.querySelectorAll('[data-v-pay]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!canPerform('accounts', 'approve')) return;
        const no = btn.getAttribute('data-v-pay');
        try {
          const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' });
          erpLedger.pay(no, today, who());
          saveAll(true);
          renderAccountsTab();
          toast(`Voucher ${no} paid & payable cleared.`);
        } catch (err) {
          toast(err.message);
        }
      });
    });

    tbody.querySelectorAll('[data-v-void]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!canPerform('accounts', 'approve')) return;
        if (btn.getAttribute('data-armed') !== '1') {
          btn.setAttribute('data-armed', '1'); btn.textContent = 'Sure?';
          setTimeout(() => { btn.setAttribute('data-armed', '0'); btn.textContent = 'Void'; }, 4000);
          return;
        }
        const no = btn.getAttribute('data-v-void');
        try {
          erpLedger.voidVoucher(no, new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' }), who(), 'Voided by user');
          saveAll(true); renderAccountsTab(); toast(`Voucher ${no} voided.`);
        } catch (err) { toast(err.message); }
      });
    });

    const tb = erpLedger.trialBalance();
    if (tbStatus) {
      tbStatus.textContent = tb.balanced ? `Balanced · Dr ${tb.totalDr} = Cr ${tb.totalCr} OMR` : `Unbalanced · Dr ${tb.totalDr} <> Cr ${tb.totalCr}`;
      tbStatus.className = `mono ${tb.balanced ? 'status-text-done' : 'status-text-danger'}`;
    }
    if (tbBody) {
      tbBody.innerHTML = tb.rows.map(([code, name, dr, cr]) => `
        <tr>
          <td class="mono">${esc(code)}</td>
          <td>${esc(name)}</td>
          <td class="num">${esc(dr)}</td>
          <td class="num">${esc(cr)}</td>
        </tr>
      `).join('') || '<tr><td colspan="4" class="empty-state">No posted journal entries yet.</td></tr>';
    }
  }

  // Site, Procurement, Compliance & Photo Check-In Tab Renderer
  function renderSiteTab() {
    const pd = (bridge && bridge.getState().data.projectDetails) || {};
    const projUpper = String(pd.projectName || 'PROJECT DETAILS NOT SET').toUpperCase();
    const lhProj = document.getElementById('erp-lh-proj');
    const lhSub = document.getElementById('erp-lh-sub');
    if (lhProj) lhProj.textContent = projUpper;
    const other = global.ERPBuilding && global.ERPBuilding !== 'b1';
    if (lhSub) lhSub.textContent = other ? [pd.plotNo, pd.location].filter(Boolean).join(' • ') : [pd.plotNo, pd.location, erpExtras.coords].filter(Boolean).join(' • ');
    if (other) {
      const mrNo = document.getElementById('erp-prev-mr-no');
      if (mrNo) mrNo.textContent = erpExtras.requisition.mrNo || '';
    }
    const codes = MUSCAT_DATA.floors.map(x => x.code);
    ['erp-mr-floor', 'erp-sign-floor'].forEach(id => {
      const sel = document.getElementById(id);
      if (sel && [...sel.options].map(o => o.value).filter(Boolean).join() !== codes.join()) {
        const v = sel.value; sel.innerHTML = '<option value="">Select floor</option>';
        codes.forEach(c => sel.add(new Option(c, c))); sel.value = codes.includes(v) ? v : '';
      }
    });

    const imgSlot = document.getElementById('erp-lh-img-slot');
    if (imgSlot) {
      imgSlot.innerHTML = erpExtras.requisition.letterheadImg
        ? `<img src="${erpExtras.requisition.letterheadImg}" alt="Company Letterhead" style="max-height:70px;margin-bottom:8px;display:block;" />`
        : '';
    }

    const mrItem = document.getElementById('erp-mr-item');
    const mrQty = document.getElementById('erp-mr-qty');
    const mrFloor = document.getElementById('erp-mr-floor');
    if (mrItem && document.activeElement !== mrItem) mrItem.value = erpExtras.requisition.item;
    if (mrQty && document.activeElement !== mrQty) mrQty.value = erpExtras.requisition.qty;
    if (mrFloor && document.activeElement !== mrFloor) mrFloor.value = erpExtras.requisition.floor;
    const extraHost = document.getElementById('erp-mr-extra-lines');
    if (extraHost && document.activeElement && !extraHost.contains(document.activeElement)) {
      extraHost.innerHTML = '';
      (Array.isArray(erpExtras.requisition.items) ? erpExtras.requisition.items : []).forEach((line, index) => {
        const row = document.createElement('div'); row.className = 'erp-form-grid'; row.style.marginTop = '6px';
        row.innerHTML = '<div class="erp-field"><label>Material ' + (index + 2) + '</label><input class="search-input" data-mr-extra="item" placeholder="Product name"></div><div class="erp-field"><label>Unit</label><input class="search-input" data-mr-extra="unit" placeholder="bags, kg, pcs"></div><div class="erp-field"><label>Quantity</label><input class="search-input" data-mr-extra="qty" type="number" min="0.001" step="any" placeholder="Quantity"></div><div class="erp-field"><label>&nbsp;</label><button type="button" class="btn" data-mr-remove="' + index + '">Remove</button></div>';
        row.querySelector('[data-mr-extra="item"]').value = line.item || ''; row.querySelector('[data-mr-extra="unit"]').value = line.unit || ''; row.querySelector('[data-mr-extra="qty"]').value = line.qty || '';
        extraHost.appendChild(row);
      });
    }

    const pItem = document.getElementById('erp-prev-item');
    const pQty = document.getElementById('erp-prev-qty');
    const pFloor = document.getElementById('erp-prev-floor');
    if (pItem) pItem.textContent = erpExtras.requisition.item;
    if (pQty) pQty.textContent = erpExtras.requisition.qty;
    if (pFloor) pFloor.textContent = erpExtras.requisition.floor;

    // Live A5 preview: show the exact printable MR format while entering the item.
    updateA5Preview();

    // Sign-offs
    const signHost = document.getElementById('erp-sign-list');
    if (signHost) {
      signHost.innerHTML = erpExtras.signOffs.map(s => `
        <div class="task-row">
          <div>
            <div class="task-row-title">${esc(s.floor)} · ${esc(s.stage)}</div>
            <div class="task-row-meta mono">${esc(s.date)}</div>
          </div>
          <span class="status-text-done mono" style="align-self:center;">✓ ${esc(s.init)}</span>
        </div>
      `).join('') || '<div class="empty-state">No supervisor sign-offs logged.</div>';
    }

    // Compliance table
    const compBody = document.getElementById('erp-compliance-tbody');
    if (compBody) {
      const canEditComp = canPerform('compliance', 'work', true);
      compBody.innerHTML = erpExtras.compliance.map((c, idx) => `
        <tr>
          <td style="font-weight:600;">${esc(c.authority)}</td>
          <td>${esc(c.scope)}</td>
          <td class="mono">${esc(c.floors)}</td>
          <td>
            <select class="sheet-cell-select" data-comp-status="${idx}" ${canEditComp ? '' : 'disabled'}>
              ${['Approved', 'In Progress', 'Pending Load Test', 'Hold'].map(opt => `<option value="${opt}" ${c.status === opt ? 'selected' : ''}>${opt}</option>`).join('')}
            </select>
          </td>
        </tr>
      `).join('');
      compBody.querySelectorAll('[data-comp-status]').forEach(sel => {
        sel.addEventListener('change', () => {
          if (!canPerform('compliance', 'work')) {
            renderSiteTab();
            return;
          }
          const idx = Number(sel.getAttribute('data-comp-status'));
          erpExtras.compliance[idx].status = sel.value;
          saveAll(true);
          toast(`Compliance status updated for ${erpExtras.compliance[idx].authority}.`);
        });
      });
    }

    // Workforce Split
    const wfBody = document.getElementById('erp-workforce-tbody');
    if (wfBody) {
      wfBody.innerHTML = erpExtras.workforce.map(w => `
        <tr>
          <td style="font-weight:600;">${esc(w.trade)}</td>
          <td>${esc(w.type)}</td>
          <td class="num">${esc(w.active)}</td>
          <td class="mono">${esc(w.output)}</td>
        </tr>
      `).join('');
    }

    // Gallery Vault
    const galHost = document.getElementById('erp-gallery-grid');
    if (galHost) {
      galHost.innerHTML = erpExtras.gallery.map(g => {
        const isVid = String(g.src).startsWith('data:video');
        const media = isVid
          ? `<video src="${g.src}" controls style="width:100%;height:120px;border-radius:8px;"></video>`
          : `<img src="${g.src}" alt="Site check-in" style="width:100%;height:120px;object-fit:cover;border-radius:8px;" />`;
        return `
          <div class="kv-item" style="padding:8px;">
            ${media}
            <div class="mono" style="font-size:0.72rem;margin-top:6px;">
              <strong>${esc(g.unit)}</strong> · ${esc(g.status)}<br/>
              <span style="color:var(--text-muted);">${esc(g.time)} (${esc(g.by || erpExtras.role)})</span>
            </div>
          </div>
        `;
      }).join('') || '<div class="empty-state" style="grid-column:1/-1;">No site check-in photos uploaded yet. Mandatory photo required before logging.</div>';
    }
  }

  // Setup & Authority Matrix Tab Renderer
  function renderSetupTab() {
    if (!bridge) return;
    const pd = bridge.getState().data.projectDetails || {};
    const map = [
      ['setup-proj', pd.projectName || ''],
      ['setup-owner', pd.ownerClient || ''],
      ['setup-plot', pd.plotNo || ''],
      ['setup-location', pd.location || ''],
      ['setup-coords', erpExtras.coords || ''],
      ['setup-eng', pd.consultant || ''],
      ['setup-inchg', pd.siteManager || erpExtras.siteInCharge || ''],
      ['setup-budget', String(erpExtras.budgetOMR || 0)],
      ['setup-start', pd.projectStartDate || ''],
      ['setup-end', pd.targetCompletion || '']
    ];
    const canEditSetup = canPerform('setup', 'work', true);
    map.forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) {
        if (document.activeElement !== el) el.value = val;
        el.disabled = !canEditSetup;
      }
    });

    const roleSel = document.getElementById('setup-role-select');
    const topRoleSel = document.getElementById('topbar-role-select');
    if (roleSel) roleSel.value = erpExtras.role;
    if (topRoleSel) topRoleSel.value = erpExtras.role;

    const authBody = document.getElementById('setup-authority-tbody');
    if (authBody) {
      const modules = ['floors', 'accounts', 'procurement', 'compliance', 'setup', 'datasheet'];
      authBody.innerHTML = ROLES.map(r => {
        const isCur = r === erpExtras.role;
        return `
          <tr style="${isCur ? 'background:var(--surface-active);font-weight:600;' : ''}">
            <td>${esc(r === 'Owner' ? 'Admin' : r)} ${isCur ? '<span class="mono" style="color:var(--accent-cyan);">(Active)</span>' : ''}</td>
            ${modules.map(m => {
              const p = AUTHORITY_MATRIX[r][m] || [];
              return `<td class="mono" style="font-size:0.72rem;">${esc(p.join(' / '))}</td>`;
            }).join('')}
          </tr>
        `;
      }).join('');
    }
  }

  function renderAllErpModules() {
    renderDashboardSliders();
    renderFloorsTabSliders();
    renderAccountsTab();
    renderSiteTab();
    renderSetupTab();
    updateSaveBadge();
  }

  function wireEvents() {
    document.getElementById('setup-timefmt')?.addEventListener('change', (e) => {
      erpExtras.use24H = e.target.value === '24';
      const b = document.getElementById('muscat-clock-fmt-btn'); if (b) b.textContent = erpExtras.use24H ? '24H' : '12H';
      saveAll(true);
    });
    // Clock 12H/24H & RTL toggle
    document.getElementById('muscat-clock-fmt-btn')?.addEventListener('click', () => {
      erpExtras.use24H = !erpExtras.use24H;
      const btn = document.getElementById('muscat-clock-fmt-btn');
      if (btn) btn.textContent = erpExtras.use24H ? '24H' : '12H';
      const sel = document.getElementById('setup-timefmt'); if (sel) sel.value = erpExtras.use24H ? '24' : '12';
      saveAll(true);
    });

    document.getElementById('erp-rtl-btn')?.addEventListener('click', () => {
      erpExtras.isRtl = !erpExtras.isRtl;
      document.body.dir = erpExtras.isRtl ? 'rtl' : 'ltr';
      const btn = document.getElementById('erp-rtl-btn');
      if (btn) btn.textContent = erpExtras.isRtl ? 'EN' : 'عربي';
      saveAll(true);
    });

    // Save Now button (Topbar + Setup)
    document.getElementById('erp-save-btn')?.addEventListener('click', () => saveAll(false));
    document.getElementById('setup-save-btn')?.addEventListener('click', () => saveAll(false));

    // Role switchers (Topbar + Setup)
    const onRoleChange = (newRole) => {
      if (!ROLES.includes(newRole) || global.ERPUser) return;
      erpExtras.role = newRole;
      saveAll(true);
      renderAllErpModules();
      toast(`Active role switched to: ${newRole}`);
    };
    document.getElementById('topbar-role-select')?.addEventListener('change', (e) => onRoleChange(e.target.value));
    document.getElementById('setup-role-select')?.addEventListener('change', (e) => onRoleChange(e.target.value));

    // Accounts: Create Voucher
    document.getElementById('acc-create-voucher-btn')?.addEventListener('click', () => {
      if (!canPerform('accounts', 'work')) return;
      if (!erpLedger) return;
      const no = document.getElementById('acc-v-no').value.trim();
      const date = document.getElementById('acc-v-date').value || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' });
      const payee = document.getElementById('acc-v-payee').value.trim();
      const category = document.getElementById('acc-v-cat').value;
      const mode = document.getElementById('acc-v-mode').value;
      const gross = Number(document.getElementById('acc-v-gross').value || 0);
      const vat = Boolean(document.getElementById('acc-v-vat').checked);
      const retentionPct = Number(document.getElementById('acc-v-ret').value || 0);
      const refNo = document.getElementById('acc-v-ref').value.trim();

      try {
        const voucher = erpLedger.createVoucher({ no, date, payee, category, mode, gross, vat, retentionPct, refNo, by: who() });
        saveAll(true);
        document.getElementById('acc-v-no').value = `PV-2026-${String(erpLedger.vouchers.length + 1).padStart(3, '0')}`;
        renderAccountsTab();
        toast(`Voucher ${no} created (PENDING approval).`);
      } catch (err) {
        toast(err.message);
      }
    });

    // Accounts: Export Ledger CSV
    document.getElementById('acc-export-csv-btn')?.addEventListener('click', exportLedgerCSV);

    // Site & Procurement: Letterhead & MR
    document.getElementById('erp-lh-file')?.addEventListener('change', (e) => {
      if (!canPerform('procurement', 'work')) return;
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        erpExtras.requisition.letterheadImg = ev.target.result;
        saveAll(true);
        renderSiteTab();
        toast('Company letterhead cloned into requisition form.');
      };
      reader.readAsDataURL(file);
    });

    const extraLines = document.getElementById('erp-mr-extra-lines');
    document.getElementById('erp-mr-add-line')?.addEventListener('click', () => {
      erpExtras.requisition.items = Array.isArray(erpExtras.requisition.items) ? erpExtras.requisition.items : [];
      erpExtras.requisition.items.push({ item: '', unit: '', qty: '' }); saveAll(true); renderSiteTab();
    });
    extraLines?.addEventListener('input', () => {
      erpExtras.requisition.items = [...extraLines.querySelectorAll('.erp-form-grid')].map(row => ({ item: row.querySelector('[data-mr-extra="item"]').value, unit: row.querySelector('[data-mr-extra="unit"]').value, qty: row.querySelector('[data-mr-extra="qty"]').value }));
      saveAll(true); updateA5Preview();
    });
    extraLines?.addEventListener('click', ev => {
      const btn = ev.target.closest('[data-mr-remove]'); if (!btn) return;
      const idx = Number(btn.getAttribute('data-mr-remove')); erpExtras.requisition.items.splice(idx, 1); saveAll(true); renderSiteTab();
    });
    ['erp-mr-item', 'erp-mr-qty', 'erp-mr-floor'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', () => {
        if (!canPerform('procurement', 'work')) {
          renderSiteTab();
          return;
        }
        erpExtras.requisition.item = document.getElementById('erp-mr-item').value;
        erpExtras.requisition.qty = document.getElementById('erp-mr-qty').value;
        erpExtras.requisition.floor = document.getElementById('erp-mr-floor').value;
        saveAll(true);
        renderSiteTab();
      });
    });

    document.getElementById('erp-print-mr-btn')?.addEventListener('click', () => {
      // Print the A5 Material Requisition format (Site & Safety) instead of the on-screen sheet.
      if (window.PrintHelper) {
        const pd = (bridge && bridge.getState().data.projectDetails) || {};
        PrintHelper.printRequisition(erpExtras.requisition, {
          project: pd.projectName || '',
          requestedBy: who()
        });
      } else {
        global.print();
      }
    });

    document.getElementById('erp-print-voucher-btn')?.addEventListener('click', () => {
      // Site & Safety: print the latest payment voucher in the A5 Payment Voucher format.
      if (!window.PrintHelper || !erpLedger || !erpLedger.vouchers.length) {
        toast('No payment voucher to print yet. Create one in Accounts first.');
        return;
      }
      const voucher = erpLedger.vouchers[erpLedger.vouchers.length - 1];
      const pd = (bridge && bridge.getState().data.projectDetails) || {};
      PrintHelper.printVoucher(voucher, {
        project: pd.projectName || '',
        contact: pd.phone || pd.mobile || '',
        preparedBy: who()
      });
    });

    // Supervisor Sign-Off Stamp
    document.getElementById('erp-sign-btn')?.addEventListener('click', () => {
      if (!canPerform('floors', 'approve')) return;
      const floor = document.getElementById('erp-sign-floor').value;
      const stage = document.getElementById('erp-sign-stage').value;
      const init = document.getElementById('erp-sign-init').value.trim() || 'QA-QC';
      const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' });
      erpExtras.signOffs.unshift({ floor, stage, init, date });
      saveAll(true);
      renderSiteTab();
      toast(`Sign-off stamped: ${floor} (${stage}) by ${init}`);
    });

    // Mandatory Photo Check-In
    document.getElementById('erp-checkin-btn')?.addEventListener('click', () => {
      if (!canPerform('floors', 'work')) return;
      const fileInp = document.getElementById('erp-chk-photo');
      const file = fileInp && fileInp.files && fileInp.files[0];
      if (!file) {
        toast('Mandatory site photo or video is required before logging check-in.');
        return;
      }
      const unit = document.getElementById('erp-chk-unit').value;
      const status = document.getElementById('erp-chk-status').value;
      const reader = new FileReader();
      reader.onload = (ev) => {
        erpExtras.gallery.unshift({
          unit,
          status,
          src: ev.target.result,
          time: new Date().toLocaleString('en-GB', { timeZone: 'Asia/Muscat', hour12: !erpExtras.use24H }),
          by: who()
        });
        fileInp.value = '';
        saveAll(true);
        renderSiteTab();
        toast(`Site check-in logged for ${unit}.`);
      };
      reader.readAsDataURL(file);
    });

    // Setup Metadata live updates
    const setupFields = ['setup-proj', 'setup-owner', 'setup-plot', 'setup-location', 'setup-coords', 'setup-eng', 'setup-inchg', 'setup-budget', 'setup-start', 'setup-end'];
    setupFields.forEach(id => {
      document.getElementById(id)?.addEventListener('input', () => {
        if (!canPerform('setup', 'work')) {
          renderSetupTab();
          return;
        }
        const st = bridge.getState();
        st.data.projectDetails = st.data.projectDetails || {};
        const pd = st.data.projectDetails;
        pd.projectName = document.getElementById('setup-proj').value;
        pd.ownerClient = document.getElementById('setup-owner').value;
        pd.plotNo = document.getElementById('setup-plot').value;
        pd.location = document.getElementById('setup-location').value;
        erpExtras.coords = document.getElementById('setup-coords').value;
        pd.consultant = document.getElementById('setup-eng').value;
        pd.siteManager = document.getElementById('setup-inchg').value;
        erpExtras.siteInCharge = pd.siteManager;
        erpExtras.budgetOMR = Number(document.getElementById('setup-budget').value || 0);
        pd.projectStartDate = document.getElementById('setup-start').value;
        pd.targetCompletion = document.getElementById('setup-end').value;
        saveAll(true);
        bridge.renderAll();
        renderAccountsTab();
        renderSiteTab();
      });
    });

    // Backup & Restore buttons
    document.getElementById('setup-export-json-btn')?.addEventListener('click', exportBackupJSON);
    const jsonInp = document.getElementById('setup-import-json-input');
    document.getElementById('setup-import-json-btn')?.addEventListener('click', () => {
      if (!canPerform('setup', 'work')) return;
      jsonInp?.click();
    });
    jsonInp?.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) importBackupJSON(f);
      jsonInp.value = '';
    });
    document.getElementById('setup-export-csv-btn')?.addEventListener('click', exportLedgerCSV);

    document.getElementById('setup-reset-btn')?.addEventListener('click', () => {
      if (!canPerform('setup', 'approve')) return;
      if (global.ERPBuilding && global.ERPBuilding !== 'b1') { toast('Reset is only for the first building. Use Data Manager > Backups instead.'); return; }
      if (!global.confirm('Reset all project progress, ledger, and ERP settings to default baseline?')) return;
      // Safety copy first, then clear the two keys, wait for the server to confirm, then reload.
      Promise.resolve(global.ErpStore && ErpStore.createBackup ? ErpStore.createBackup() : null).catch(() => null).then(() => {
        ErpKV.removeItem(ERP_STORAGE_KEY);
        ErpKV.removeItem(LEDGER_STORAGE_KEY);
        return ErpStore.flush();
      }).then((errs) => {
        if (errs && errs.length) { toast('Reset NOT completed: ' + errs[0]); return; }
        global.location.reload();
      });
    });
  }

  function syncUiPrefsFromExtras() {
    document.body.dir = erpExtras.isRtl ? 'rtl' : 'ltr';
    const fmtBtn = document.getElementById('muscat-clock-fmt-btn');
    if (fmtBtn) fmtBtn.textContent = erpExtras.use24H ? '24H' : '12H';
    const tf = document.getElementById('setup-timefmt'); if (tf) tf.value = erpExtras.use24H ? '24' : '12';
    const rtlBtn = document.getElementById('erp-rtl-btn');
    if (rtlBtn) rtlBtn.textContent = erpExtras.isRtl ? 'EN' : 'عربي';
  }

  function init(erpBridge) {
    bridge = erpBridge;
    initLedger();
    loadSavedState();
    if (global.ERPUser) erpExtras.role = global.ERPUser.role;
    syncUiPrefsFromExtras();
    syncMuscatModelFromProjectData();
    wireEvents();
    startPrayerClock();

    // Pre-fill voucher date with Muscat local date
    const dateInp = document.getElementById('acc-v-date');
    if (dateInp && !dateInp.value) {
      dateInp.value = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' });
    }

    if (autoSaveTimer) clearInterval(autoSaveTimer);
    autoSaveTimer = setInterval(() => { if (autoSaveOn() && erpExtras.role !== 'Viewer') saveAll(true); }, 30000);
    initAutoSave();

    renderAllErpModules();
    if (bridge && typeof bridge.renderAll === 'function') {
      bridge.renderAll();
    }
  }

  global.MuscatERP = {
    getOverview: () => (erpLedger ? erpLedger.overview(erpExtras.budgetOMR || 0) : null),   // v4.5.2 (5D budget variance)
    MUSCAT_DATA,
    PRAYER_TIMES,
    sanitizeExtras,
    ROLES,
    AUTHORITY_MATRIX,
    init,
    refreshFromStore: () => { loadSavedState(); updateSaveBadge(); return true; },
    getLedger: () => erpLedger,
    getExtras: () => erpExtras,
    canPerform,
    saveAll: (silent) => saveAll(silent, true),
    exportBackupJSON,
    importBackupJSON,
    exportLedgerCSV,
    renderAllErpModules,
    renderDashboardSliders,
    renderFloorsTabSliders,
    renderAccountsTab,
    renderSiteTab,
    renderSetupTab
  };
})(window);

