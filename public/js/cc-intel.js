/* ApexGrid 4.8.0 - Command Centre intelligence. Every number comes from the saved project records; with no records the cards show zero or a dash.
   Adds: 6 KPI cards, an Alerts / Milestones / Field / Ongoing panel, and an Analytics studio (24 chart types) in the bottom deck. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var num = function (v) { var n = Number(v); return isFinite(n) ? n : 0; };
  var pc = function (v) { return Math.max(0, Math.min(100, Math.round(num(v)))); };
  var avg = function (a) { return a.length ? a.reduce(function (x, y) { return x + num(y); }, 0) / a.length : 0; };
  var omr = function (v) { return num(v).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }); };
  var MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function iso(s) { s = String(s || '').trim(); var m = /^(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{2,4})$/.exec(s); if (m) { var i = MON.indexOf(m[2].toLowerCase()); if (i < 0) return ''; return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + String(i + 1).padStart(2, '0') + '-' + m[1].padStart(2, '0'); } return /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : ''; }
  var DAY = 86400000, todayMs = function () { var n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()); };
  var ms = function (s) { var t = Date.parse(iso(s)); return isFinite(t) ? t : null; };

  var field = { items: [], at: 0 };
  function loadField() { if (Date.now() - field.at < 45000) return; field.at = Date.now(); fetch('/api/field', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && Array.isArray(j.items)) { field.items = j.items; } }).catch(function () { /* offline: keep the last list */ }); }

  function snapshot() {
    var B = window.__erpBridge; if (!B) return null;
    var st = B.getState(), d = st.data || {}, pd = d.projectDetails || {}, ex = (window.MuscatERP && window.MuscatERP.getExtras && window.MuscatERP.getExtras()) || {};
    var s1 = pc(avg((d.stage1Floors || []).map(function (f) { return f.overall; }))), s2 = pc(avg((d.stage2Floors || []).map(function (f) { return f.overall; })));
    var all = pc((d.stage1Floors || []).length && (d.stage2Floors || []).length ? (s1 + s2) / 2 : s1 || s2);
    var a = ms(pd.projectStartDate), b = ms(pd.targetCompletion), t = todayMs(), planned = null, daysLeft = null;
    if (a != null && b != null && b > a) { planned = pc(100 * (t - a) / (b - a)); daysLeft = Math.round((b - t) / DAY); }
    var ov = null; try { ov = window.MuscatERP.getOverview(); } catch (e) { ov = null; }
    var inv = { items: 0, low: 0, out: 0, value: 0 }; try { if (window.InventoryPro) inv = window.InventoryPro.totals(); } catch (e) { /* no stock yet */ }
    var wf = ex.workforce || [], active = wf.reduce(function (x, w) { return x + num(w.active); }, 0);
    var pending = field.items.filter(function (x) { return x.status === 'Pending'; });
    var alerts = [];
    (d.milestones || []).forEach(function (m) { var e = ms(m.plannedEnd); if (e != null && e < t && num(m.progress) < 100 && !/complete|cancel/i.test(m.status || '')) alerts.push({ lv: 'high', t: 'Overdue: ' + (m.milestone || m.phase || 'Milestone'), s: Math.round((t - e) / DAY) + ' days late · ' + pc(m.progress) + '% done' }); });
    if (planned != null) { var keys = {}; (d.stage1Floors || []).concat(d.stage2Floors || []).forEach(function (f) { (keys[f.key] = keys[f.key] || []).push(num(f.overall)); }); Object.keys(keys).forEach(function (k) { var v = avg(keys[k]); if (planned - v >= 15) alerts.push({ lv: 'med', t: k + ' is behind plan', s: pc(v) + '% done, plan ' + planned + '%' }); }); }
    if (inv.out > 0) alerts.push({ lv: 'high', t: inv.out + ' stock item' + (inv.out > 1 ? 's' : '') + ' out of stock', s: 'Open Inventory' });
    if (inv.low > 0) alerts.push({ lv: 'med', t: inv.low + ' stock item' + (inv.low > 1 ? 's' : '') + ' low', s: 'Reorder soon' });
    if (pending.length) alerts.push({ lv: 'med', t: pending.length + ' field update' + (pending.length > 1 ? 's' : '') + ' waiting for approval', s: 'Open Inventory > Field requests' });
    if (ov && ov.budget > 0 && ov.spent > ov.budget) alerts.push({ lv: 'high', t: 'Spending is over budget', s: 'OMR ' + omr(ov.spent - ov.budget) + ' over' });
    alerts.sort(function (x, y) { return (x.lv === 'high' ? 0 : 1) - (y.lv === 'high' ? 0 : 1); });
    var upcoming = (d.milestones || []).map(function (m) { return { n: m.milestone || m.phase, e: ms(m.plannedEnd), p: pc(m.progress) }; }).filter(function (m) { return m.e != null && m.p < 100; }).sort(function (x, y) { return x.e - y.e; });
    return { st: st, d: d, pd: pd, ex: ex, s1: s1, s2: s2, all: all, planned: planned, daysLeft: daysLeft, ov: ov, inv: inv, wf: wf, active: active, pending: pending, alerts: alerts, upcoming: upcoming, today: t };
  }

  // ---------- KPI strip ----------
  function kpis(S) {
    var variance = S.planned == null ? null : S.all - S.planned;
    var sched = S.daysLeft == null ? ['—', 'Add start and target dates'] : [S.daysLeft >= 0 ? S.daysLeft + ' days' : Math.abs(S.daysLeft) + ' days late', variance >= -2 ? 'On track' : 'Behind by ' + Math.abs(variance) + ' pts'];
    var spent = S.ov ? S.ov.spent : 0, budget = S.ov ? S.ov.budget : 0;
    var cards = [
      ['Overall progress', S.all + '%', S.planned == null ? 'No schedule dates yet' : 'Plan ' + S.planned + '% · ' + (variance >= 0 ? '+' : '') + variance + ' pts', S.all, variance != null && variance < -2 ? 'warn' : ''],
      ['Time left', sched[0], sched[1], S.planned == null ? 0 : S.planned, variance != null && variance < -2 ? 'warn' : ''],
      ['Spent (OMR)', omr(spent), budget ? 'of ' + omr(budget) + ' budget' : 'No budget set in Setup', budget ? pc(100 * spent / budget) : 0, budget && spent > budget ? 'bad' : ''],
      ['Workforce today', String(S.active), S.wf.length + ' trade' + (S.wf.length === 1 ? '' : 's') + ' on site', 0, ''],
      ['Materials', S.inv.low + S.inv.out + ' alert' + (S.inv.low + S.inv.out === 1 ? '' : 's'), S.inv.items + ' items · ' + S.inv.out + ' out · ' + S.inv.low + ' low', 0, S.inv.out ? 'bad' : S.inv.low ? 'warn' : ''],
      ['Alerts', String(S.alerts.length), S.alerts.length ? S.alerts.filter(function (a) { return a.lv === 'high'; }).length + ' critical' : 'All clear', 0, S.alerts.some(function (a) { return a.lv === 'high'; }) ? 'bad' : S.alerts.length ? 'warn' : '']
    ];
    return cards.map(function (c) { return '<div class="cc-kpi ' + c[4] + '"><span class="cc-k-l">' + esc(c[0]) + '</span><b class="cc-k-v mono">' + esc(c[1]) + '</b><span class="cc-k-s">' + esc(c[2]) + '</span>' + (c[3] ? '<i class="cc-k-bar"><u style="width:' + pc(c[3]) + '%"></u></i>' : '') + '</div>'; }).join('');
  }

  // ---------- intelligence tabs ----------
  var tab = 'alerts';
  function works(S) { var m = {}; (S.d.stage1Floors || []).concat(S.d.stage2Floors || []).forEach(function (f) { (f.tasks || []).forEach(function (t) { (m[t.work] = m[t.work] || []).push(num(t.progress)); }); }); return m; }
  function intel(S) {
    var rows = '';
    if (tab === 'alerts') rows = S.alerts.length ? S.alerts.slice(0, 7).map(function (a) { return '<div class="cc-row ' + a.lv + '"><i></i><div><b>' + esc(a.t) + '</b><span>' + esc(a.s) + '</span></div></div>'; }).join('') : '<div class="ck-note">No alerts. Nothing is late, low or waiting.</div>';
    else if (tab === 'miles') rows = S.upcoming.length ? S.upcoming.slice(0, 6).map(function (m) { var dd = Math.round((m.e - S.today) / DAY); return '<div class="cc-row ' + (dd < 0 ? 'high' : '') + '"><i></i><div><b>' + esc(m.n) + '</b><span>' + new Date(m.e).toISOString().slice(0, 10) + ' · ' + (dd < 0 ? Math.abs(dd) + ' days late' : dd + ' days') + ' · ' + m.p + '%</span></div></div>'; }).join('') : '<div class="ck-note">No open milestones with dates.</div>';
    else if (tab === 'field') rows = field.items.length ? field.items.slice(0, 6).map(function (x) { return '<div class="cc-row ' + (x.status === 'Pending' ? 'med' : '') + '"><i></i><div><b>' + esc((x.type || 'update') + (x.floor ? ' · ' + x.floor : '')) + '</b><span>' + esc(x.status || '') + (x.text || x.note || x.summary ? ' · ' + esc(String(x.text || x.note || x.summary).slice(0, 48)) : '') + '</span></div></div>'; }).join('') : '<div class="ck-note">No field updates yet.</div>';
    else { var w = works(S), list = Object.keys(w).map(function (k) { return { k: k, v: avg(w[k]) }; }).filter(function (x) { return x.v > 0 && x.v < 100; }).sort(function (a, b) { return b.v - a.v; }); rows = list.length ? list.slice(0, 6).map(function (x) { return '<div class="cc-row"><i></i><div><b>' + esc(x.k) + '</b><span>' + pc(x.v) + '% average</span></div><em class="cc-bar"><u style="width:' + pc(x.v) + '%"></u></em></div>'; }).join('') : '<div class="ck-note">No work in progress.</div>'; }
    var tabs = [['alerts', 'Alerts', S.alerts.length], ['miles', 'Milestones', S.upcoming.length], ['field', 'Field', field.items.length], ['ongoing', 'Ongoing', 0]];
    return '<div class="cc-tabs">' + tabs.map(function (t) { return '<button type="button" class="vp-btn' + (t[0] === tab ? ' active' : '') + '" data-cc-tab="' + t[0] + '">' + t[1] + (t[2] ? ' <small>' + t[2] + '</small>' : '') + '</button>'; }).join('') + '</div><div class="cc-list">' + rows + '</div>';
  }

  // ---------- chart studio ----------
  var CL = function () { return window.ChartLib; };
  var studio = { type: 'bar', ds: 'floors', floor: '', from: '', to: '' }, DSN = { floors: 'Progress by floor', works: 'Progress by work item', status: 'Work items by status', spend: 'Spend by month (OMR)', history: 'Progress history', workforce: 'Workforce by trade', stock: 'Stock status', schedule: 'Milestone schedule', flow: 'Work flow: stage > floor > status' };
  var DSN_NEEDS = { floors: 'category', works: 'category', status: 'category', spend: 'category', history: 'category', workforce: 'category', stock: 'category', schedule: 'schedule', flow: 'flow' };
  function datasets(S) {
    var d = S.d, fl = {}, keep = function (k) { return !studio.floor || k === studio.floor; };
    (d.stage1Floors || []).forEach(function (f) { (fl[f.key] = fl[f.key] || {}).s1 = num(f.overall); });
    (d.stage2Floors || []).forEach(function (f) { (fl[f.key] = fl[f.key] || {}).s2 = num(f.overall); });
    var keys = Object.keys(fl).filter(keep), short = function (k) { return /^GROUND/i.test(k) ? 'GF' : String(k).toUpperCase().replace(/FLOOR\s*/, 'F').slice(0, 6); };
    var out = {};
    out.floors = { labels: keys.map(short), keys: keys, series: [{ name: 'Stage 1', values: keys.map(function (k) { return fl[k].s1 || 0; }) }, { name: 'Stage 2', values: keys.map(function (k) { return fl[k].s2 || 0; }) }, { name: 'Overall', values: keys.map(function (k) { var a = fl[k]; return a.s1 != null && a.s2 != null ? (a.s1 + a.s2) / 2 : (a.s1 != null ? a.s1 : a.s2) || 0; }) }], unit: '%' };
    var wk = {}, cnt = { 'Not Started': 0, 'In-Progress': 0, 'Completed': 0 };
    (d.stage1Floors || []).concat(d.stage2Floors || []).filter(function (f) { return keep(f.key); }).forEach(function (f) { (f.tasks || []).forEach(function (t) { (wk[t.work] = wk[t.work] || []).push(num(t.progress)); var p = num(t.progress); cnt[p >= 100 ? 'Completed' : p > 0 ? 'In-Progress' : 'Not Started']++; }); });
    var wn = Object.keys(wk).slice(0, 14);
    out.works = { labels: wn, series: [{ name: 'Average progress', values: wn.map(function (k) { return avg(wk[k]); }) }, { name: 'Target', values: wn.map(function () { return 100; }) }], unit: '%' };
    out.status = { labels: Object.keys(cnt), series: [{ name: 'Work items', values: Object.keys(cnt).map(function (k) { return cnt[k]; }) }], unit: '' };
    var by = {}; try { window.MuscatERP.getLedger().vouchers.filter(function (v) { return v.status !== 'VOID'; }).forEach(function (v) { var m = String(v.date).slice(0, 7); if ((!studio.from || m >= studio.from.slice(0, 7)) && (!studio.to || m <= studio.to.slice(0, 7))) by[m] = (by[m] || 0) + num(v.gross) / 1000; }); } catch (e) { /* no ledger */ }
    var ms2 = Object.keys(by).sort(); out.spend = { labels: ms2, series: [{ name: 'Spend (OMR)', values: ms2.map(function (m) { return by[m]; }) }], unit: 'OMR' };
    var hist = {}; try { hist = JSON.parse(window.ErpKV.getItem('erp_progress_history') || '{}') || {}; } catch (e) { hist = {}; }
    var hd = Object.keys(hist).sort().filter(function (k) { return (!studio.from || k >= studio.from) && (!studio.to || k <= studio.to); });
    var a = ms(S.pd.projectStartDate), b = ms(S.pd.targetCompletion);
    out.history = { labels: hd.map(function (k) { return k.slice(5); }), series: [{ name: 'Overall', values: hd.map(function (k) { return hist[k].all; }) }, { name: 'Stage 1', values: hd.map(function (k) { return hist[k].s1; }) }, { name: 'Stage 2', values: hd.map(function (k) { return hist[k].s2; }) }], unit: '%', planned: a != null && b != null && b > a ? hd.map(function (k) { return pc(100 * (Date.parse(k) - a) / (b - a)); }) : null };
    out.workforce = { labels: S.wf.map(function (w) { return w.trade; }), series: [{ name: 'Active today', values: S.wf.map(function (w) { return num(w.active); }) }], unit: '' };
    var items = []; try { items = window.InventoryPro ? window.InventoryPro.items() : []; } catch (e) { items = []; }
    var sc = { OK: 0, Low: 0, Out: 0 }; items.forEach(function (i) { sc[window.InventoryPro.status(i)]++; });
    out.stock = { labels: Object.keys(sc), series: [{ name: 'Items', values: Object.keys(sc).map(function (k) { return sc[k]; }) }], unit: '' };
    out.schedule = { schedule: (d.milestones || []).map(function (m) { return { name: m.milestone || m.phase, start: iso(m.plannedStart), end: iso(m.plannedEnd), progress: m.progress }; }).filter(function (x) { return x.start && x.end && (!studio.from || x.end >= studio.from) && (!studio.to || x.start <= studio.to); }) };
    var links = [], l1 = {}, l2 = {};
    [['Stage 1', d.stage1Floors], ['Stage 2', d.stage2Floors]].forEach(function (g) { (g[1] || []).filter(function (f) { return keep(f.key); }).forEach(function (f) { var n = (f.tasks || []).length; if (n) l1[g[0] + '|' + f.key] = n; (f.tasks || []).forEach(function (t) { var p = num(t.progress), s = p >= 100 ? 'Completed' : p > 0 ? 'In progress' : 'Not started'; l2[f.key + '|' + s] = (l2[f.key + '|' + s] || 0) + 1; }); }); });
    Object.keys(l1).forEach(function (k) { var p = k.split('|'); links.push({ source: p[0], target: p[1], value: l1[k] }); });
    Object.keys(l2).forEach(function (k) { var p = k.split('|'); links.push({ source: p[0], target: p[1], value: l2[k] }); });
    out.flow = { links: links, unit: '' };
    return out;
  }
  function studioHTML() {
    var types = CL().types, groups = { category: 'Data charts', schedule: 'Schedule charts', flow: 'Flow charts' }, opt = '';
    Object.keys(groups).forEach(function (g) { opt += '<optgroup label="' + groups[g] + '">' + Object.keys(types).filter(function (k) { return types[k].needs === g; }).map(function (k) { return '<option value="' + k + '"' + (k === studio.type ? ' selected' : '') + '>' + types[k].name + '</option>'; }).join('') + '</optgroup>'; });
    return '<div class="cs-bar"><label>Chart<select id="cs-type" class="select-input">' + opt + '</select></label><label>Data<select id="cs-ds" class="select-input"></select></label><label>Floor<select id="cs-floor" class="select-input"></select></label><label>From<input id="cs-from" type="date" class="search-input"></label><label>To<input id="cs-to" type="date" class="search-input"></label><span class="cs-sp"></span><button type="button" class="vp-btn" id="cs-png">Export PNG</button><button type="button" class="vp-btn" id="cs-csv">Export CSV</button></div><div class="cs-chart" id="cs-chart"></div><div class="cs-note ck-note" id="cs-note">Click a bar, slice or point to drill down.</div>';
  }
  function drawStudio(S) {
    var host = $('cc-studio'); if (!host || !CL()) return;
    if (!host.dataset.ready) {
      host.innerHTML = studioHTML(); host.dataset.ready = '1';
      host.addEventListener('change', function (e) {
        var t = e.target; if (t.id === 'cs-type') { studio.type = t.value; var need = CL().types[t.value].needs; if (DSN_NEEDS[studio.ds] !== need) studio.ds = Object.keys(DSN_NEEDS).filter(function (k) { return DSN_NEEDS[k] === need; })[0]; }
        else if (t.id === 'cs-ds') studio.ds = t.value; else if (t.id === 'cs-floor') studio.floor = t.value; else if (t.id === 'cs-from') studio.from = t.value; else if (t.id === 'cs-to') studio.to = t.value;
        refreshStudio();
      });
      host.addEventListener('click', function (e) {
        var hit = e.target.closest('.cl-hit'), n = $('cs-note');
        if (hit) { var lab = hit.getAttribute('data-label'), ds = studio.last && studio.last[studio.ds], k = ds && ds.keys && ds.labels.indexOf(lab) > -1 ? ds.keys[ds.labels.indexOf(lab)] : null, tip = hit.querySelector('title'); n.textContent = (tip ? tip.textContent : lab) + (k ? '  ·  showing ' + k + ' in the 3D view' : ''); if (k && window.__erpBridge) { var st = window.__erpBridge.getState(); st.selectedFloorKey = k; if (st.three) st.three.selectedLevelKey = k; if (window.__erpRenderAll) window.__erpRenderAll(); } }
        if (e.target.id === 'cs-csv') { var dd = studio.last && studio.last[studio.ds]; download('apexgrid-' + studio.ds + '.csv', 'text/csv;charset=utf-8', '\uFEFF' + CL().toCSV(dd || {})); }
        if (e.target.id === 'cs-png') exportPng();
      });
    }
    studio.last = datasets(S); var g = JSON.stringify([studio.type, studio.ds, studio.floor, studio.from, studio.to, studio.last]); if (g === studio.sig) return; refreshStudio(S);
  }
  function refreshStudio(S) {
    S = S || snapshot(); if (!S) return; studio.last = datasets(S);
    var need = CL().types[studio.type].needs, ds = $('cs-ds'), fl = $('cs-floor');
    ds.innerHTML = Object.keys(DSN).filter(function (k) { return DSN_NEEDS[k] === need; }).map(function (k) { return '<option value="' + k + '"' + (k === studio.ds ? ' selected' : '') + '>' + DSN[k] + '</option>'; }).join('');
    var all = {}; (S.d.stage1Floors || []).concat(S.d.stage2Floors || []).forEach(function (f) { all[f.key] = 1; });
    fl.innerHTML = '<option value="">All floors</option>' + Object.keys(all).map(function (k) { return '<option value="' + esc(k) + '"' + (k === studio.floor ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
    $('cs-type').value = studio.type; $('cs-from').value = studio.from; $('cs-to').value = studio.to;
    $('cs-chart').innerHTML = CL().render(studio.type, studio.last[studio.ds] || {}); studio.sig = JSON.stringify([studio.type, studio.ds, studio.floor, studio.from, studio.to, studio.last]);
  }
  function download(name, type, body) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type: type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  function exportPng() {
    var svg = document.querySelector('#cs-chart svg'); if (!svg) return;
    var cs = getComputedStyle(document.documentElement), src = new XMLSerializer().serializeToString(svg).replace(/var\((--[\w-]+)(?:,([^)]*))?\)/g, function (_, n, f) { var v = cs.getPropertyValue(n).trim(); return v || (f || '#888').trim(); });
    var img = new Image(), dark = document.documentElement.classList.contains('dark');
    img.onload = function () { var c = document.createElement('canvas'); c.width = 1440; c.height = 440; var g = c.getContext('2d'); g.fillStyle = dark ? '#0d0f12' : '#f4f2ec'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); c.toBlob(function (b) { download('apexgrid-' + studio.ds + '-' + studio.type + '.png', 'image/png', b); }); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
  }

  // ---------- mount ----------
  var sig = '';
  function mount() {
    var ck = $('cockpit'); if (!ck || ck.dataset.cc) return; ck.dataset.cc = '1';
    var strip = document.createElement('div'); strip.className = 'ck-kpis'; strip.id = 'cc-kpis'; ck.insertBefore(strip, ck.firstChild);
    var right = ck.querySelector('.ck-right'), panel = document.createElement('div'); panel.className = 'glass-card ck-panel'; panel.id = 'cc-intel';
    panel.innerHTML = '<div class="ck-h"><span>Operational intelligence</span></div><div class="cc-body"></div>'; right.insertBefore(panel, right.firstChild);
    panel.addEventListener('click', function (e) { var b = e.target.closest('[data-cc-tab]'); if (b) { tab = b.getAttribute('data-cc-tab'); sig = ''; tick(); } });
    var deck = ck.querySelector('.ck-deck'), tabs = deck.querySelector('.ck-tabs');
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'vp-btn'; btn.setAttribute('data-deck', 'analytics'); btn.textContent = 'Analytics'; tabs.appendChild(btn);
    var page = document.createElement('div'); page.className = 'ck-page'; page.setAttribute('data-page', 'analytics'); page.id = 'cc-studio'; deck.appendChild(page);
  }
  function tick() {
    try {
      mount(); var ib = $('apx-input'); if (ib && /\uD83C\uDF99/.test(ib.placeholder)) ib.placeholder = 'Ask about progress, stock, budget or alerts · اسأل عن التقدم أو المخزون';
      var S = snapshot(); if (!S) return; loadField();
      var s = JSON.stringify([S.all, S.planned, S.daysLeft, S.ov, S.inv, S.active, S.alerts.length, S.upcoming.length, tab, field.items.length, S.st.selectedFloorKey, studio]);
      if (s !== sig) { sig = s; $('cc-kpis').innerHTML = kpis(S); document.querySelector('#cc-intel .cc-body').innerHTML = intel(S); }
      var deck = document.querySelector('.ck-deck'); if (deck && deck.dataset.show === 'analytics') drawStudio(S);
    } catch (e) { if (window.console) console.warn('[cc-intel]', e); }
  }

  // ---------- chatbot answers from the saved records (read-only; nothing here changes data) ----------
  window.CCChat = { answer: function (s, lang) {
    var S = snapshot(); if (!S) return null; var ar = lang === 'ar';
    var any = function (re) { return re.test(s); };
    if (any(/\b(alerts?|problems?|issues?|delays?|delayed|overdue|late|risks?)\b|تنبيه|تنبيهات|متأخر|تأخير|مشاكل/)) return S.alerts.length ? (ar ? 'التنبيهات:\n' : 'Alerts:\n') + S.alerts.slice(0, 8).map(function (a) { return '• ' + a.t + ' — ' + a.s; }).join('\n') : (ar ? 'لا توجد تنبيهات حالياً.' : 'No alerts right now. Nothing is late, low or waiting.');
    if (any(/\b(summary|overview|project status|how is the project|report)\b|ملخص|نظرة عامة|حالة المشروع/)) return (ar ? 'ملخص المشروع:\n' : 'Project summary:\n') + '• ' + (ar ? 'الإنجاز العام: ' : 'Overall progress: ') + S.all + '% (' + (ar ? 'المرحلة 1: ' : 'Stage 1: ') + S.s1 + '%, ' + (ar ? 'المرحلة 2: ' : 'Stage 2: ') + S.s2 + '%)\n• ' + (S.planned == null ? (ar ? 'لا توجد تواريخ للجدول' : 'No schedule dates set') : (ar ? 'المخطط: ' : 'Planned: ') + S.planned + '%') + '\n• ' + (ar ? 'المصروف (ريال): ' : 'Spent (OMR): ') + omr(S.ov ? S.ov.spent : 0) + '\n• ' + (ar ? 'العمال اليوم: ' : 'Workforce today: ') + S.active + '\n• ' + (ar ? 'تنبيهات: ' : 'Alerts: ') + S.alerts.length;
    if (any(/\b(workforce|workers|manpower|labou?r|crew)\b|العمال|القوى العاملة/)) return S.wf.length ? (ar ? 'القوى العاملة اليوم: ' : 'Workforce today: ') + S.active + '\n' + S.wf.map(function (w) { return '• ' + w.trade + ': ' + num(w.active); }).join('\n') : (ar ? 'لا توجد بيانات للعمال بعد.' : 'No workforce records yet.');
    if (any(/\b(milestones?|upcoming|deadlines?)\b|مراحل|مواعيد/)) return S.upcoming.length ? (ar ? 'المراحل القادمة:\n' : 'Upcoming milestones:\n') + S.upcoming.slice(0, 5).map(function (m) { return '• ' + m.n + ' — ' + new Date(m.e).toISOString().slice(0, 10) + ' (' + m.p + '%)'; }).join('\n') : (ar ? 'لا توجد مراحل مفتوحة بتواريخ.' : 'No open milestones with dates.');
    if (any(/\b(approvals?|pending)\b|موافقات|معلق/)) return S.pending.length ? (ar ? 'طلبات ميدانية بانتظار الموافقة: ' : 'Field updates waiting for approval: ') + S.pending.length : (ar ? 'لا شيء بانتظار الموافقة.' : 'Nothing is waiting for approval.');
    return null;
  } };
  window.CCIntel = { snapshot: snapshot, tick: tick };
  setTimeout(tick, 300); setInterval(tick, 1500);
})();
