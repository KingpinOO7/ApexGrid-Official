/* gsheet-import.js - v3.1.0 import an existing Google Sheet tab into the ERP data. */
(function (root) {
  'use strict';
  const STATUS = (typeof module === 'object' && module.exports ? require('./work-status.js') : window.ApexStatus).LIST, ApexStatus = typeof module === 'object' && module.exports ? require('./work-status.js') : window.ApexStatus; // B 4.10.0
  const digits = s => String(s == null ? '' : s).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6F0).trim();
  const norm = s => digits(s).toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, '');
  const clean = v => { const t = digits(v).slice(0, 300); return /^\[.*\]$/.test(t) ? '' : t; };

  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    const s = String(text).replace(/^﻿/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && cell === '') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  const F = (k, label, aliases, type) => ({ k, label, aliases, type });
  const TARGETS = {
    flats: { label: 'Flat Tracker', list: 'flatTracker', key: ['floor', 'flat', 'work'], need: ['floor', 'flat', 'work'], fields: [F('floor', 'Floor', []), F('flat', 'Flat', ['flatno', 'unit']), F('work', 'Work', ['workitem', 'task', 'activity']), F('status', 'Status', [], 'status'), F('progress', 'Progress %', ['progress', 'percent', 'completion'], 'pct'), F('team', 'Team', ['contractor', 'assignedteam']), F('startDate', 'Start', ['startdate']), F('finishDate', 'Finish', ['finishdate', 'enddate']), F('remarks', 'Remarks', ['notes'])] },
    milestones: { label: 'Milestones', list: 'milestones', key: ['milestone'], need: ['milestone'], fields: [F('phase', 'Phase', []), F('milestone', 'Milestone', []), F('plannedStart', 'Planned start', []), F('plannedEnd', 'Planned end', ['plannedfinish']), F('actualStart', 'Actual start', []), F('actualEnd', 'Actual end', ['actualfinish']), F('status', 'Status', [], 'status'), F('progress', 'Progress %', ['progress', 'percent'], 'pct')] },
    materials: { label: 'Materials', list: 'materials', key: ['floor', 'flat', 'itemMaterial'], need: ['itemMaterial'], fields: [F('floor', 'Floor', []), F('flat', 'Flat', []), F('workCategory', 'Category', ['workcategory']), F('itemMaterial', 'Item', ['itemmaterial', 'material', 'description']), F('unit', 'Unit', []), F('qtyRequired', 'Required', ['qtyrequired', 'quantityrequired'], 'num'), F('qtyReceived', 'Received', ['qtyreceived', 'quantityreceived'], 'num'), F('status', 'Status', []), F('supplier', 'Supplier', []), F('expectedDate', 'Expected', ['expecteddate', 'expecteddelivery'])] },
    visits: { label: 'Engineer Visits', list: 'engineerVisits', key: ['visitDate', 'engineerName', 'workInspected'], need: ['visitDate'], fields: [F('visitDate', 'Date', ['visitdate']), F('engineerName', 'Engineer', ['engineername']), F('floorArea', 'Floor / area', ['floorarea', 'floor']), F('workInspected', 'Work inspected', []), F('result', 'Result', []), F('remarks', 'Remarks', ['notes']), F('nextVisit', 'Next visit', [])] },
    workforce: { label: 'Workforce', list: 'workforce', key: ['trade'], need: ['trade'], fields: [F('trade', 'Trade', []), F('type', 'Type', []), F('active', 'On site', ['workers', 'count', 'active'], 'num'), F('output', 'Output', [])] },
    stage1: { label: 'Stage 1 Tasks', floors: 'stage1Floors', need: ['floor', 'work'], fields: [F('floor', 'Floor', []), F('work', 'Work', ['workitem', 'task', 'activity']), F('status', 'Status', [], 'status'), F('progress', 'Progress %', ['progress', 'percent', 'completion'], 'pct')] },
    stage2: { label: 'Stage 2 Tasks', floors: 'stage2Floors', need: ['floor', 'work'], fields: [] }
  };
  TARGETS.stage2.fields = TARGETS.stage1.fields;

  const names = f => [norm(f.label), norm(f.k)].concat(f.aliases);
  function detect(target, rows) {
    const t = TARGETS[target]; let best = { header: 0, map: {}, score: 0 };
    rows.slice(0, 15).forEach((r, i) => {
      const map = {}, used = new Set();
      t.fields.forEach(f => { const j = r.findIndex((c, n) => !used.has(n) && names(f).includes(norm(c))); if (j >= 0) { map[f.k] = j; used.add(j); } });
      if (used.size > best.score) best = { header: i, map, score: used.size };
    });
    return best;
  }

  function pct(v) { const t = clean(v).replace('%', '').trim(); if (t === '') return null; const n = Number(t); return isFinite(n) && n >= 0 && n <= 100 ? Math.round(n) : NaN; }
  function statusOf(v) { const n = norm(v); if (!n) return ''; const known = ApexStatus.parse(v); if (known) return known; if (['completed', 'complete', 'done', 'finished'].includes(n)) return 'Completed'; if (['inprogress', 'ongoing', 'started', 'wip'].includes(n)) return 'In-Progress'; if (['notstarted', 'pending', 'todo'].includes(n)) return 'Not Started'; return null; }
  function link(rec) {
    if (rec.progress !== undefined) rec.status = ApexStatus.statusFor(rec.progress, rec.status);
    else if (rec.status) rec.progress = ApexStatus.progressFor(rec.status, 0);
  }
  const floorKey = v => { const n = norm(v); if (/^(gf|g|ground|groundfloor)$/.test(n)) return 'ground'; if (/pent|^ph$/.test(n)) return 'ph'; const m = /\d+/.exec(n); return m ? 'f' + Number(m[0]) : n; };

  // reads the rows under the header into checked records
  function read(target, rows, header, map) {
    const t = TARGETS[target], out = [], bad = [];
    rows.slice(header + 1).forEach((r, i) => {
      const line = header + i + 2;
      if (!r.some(c => clean(c) !== '') || /^ex\.?($|[\s:])/i.test(clean(r[0]))) return;
      const rec = {}; let why = '';
      t.fields.forEach(f => {
        if (map[f.k] === undefined) return;
        const v = clean(r[map[f.k]]); if (v === '') return;
        if (f.type === 'pct') { const n = pct(v); if (Number.isNaN(n)) why = f.label + ' "' + v + '" is not 0-100'; else rec[f.k] = n; }
        else if (f.type === 'num') { const n = Number(v.replace(/,/g, '')); if (!isFinite(n) || n < 0) why = f.label + ' "' + v + '" is not a number'; else rec[f.k] = n; }
        else if (f.type === 'status') { const s = statusOf(v); if (s === null) why = 'Unknown status "' + v + '"'; else rec[f.k] = s; }
        else rec[f.k] = v;
      });
      const missing = t.need.filter(k => !rec[k]);
      if (!why && missing.length) { if (missing.length === t.need.length && !Object.values(rec).some(v => /\D/.test(String(v)))) return; why = 'Missing ' + missing.join(', '); }
      if (why) bad.push({ line, why }); else out.push({ line, rec });
    });
    return { records: out, bad };
  }

  // Stage sheets often have one column per work item: turn them into one row per floor and work item
  function widen(target, rows, current) {
    const t = TARGETS[target]; if (!t.floors) return null;
    const works = new Map(); (current || []).forEach(f => f.tasks.forEach(x => works.set(norm(x.work), x.work)));
    for (let h = 0; h < Math.min(rows.length, 15); h++) {
      const fi = rows[h].findIndex(c => norm(c) === 'floor');
      const cols = rows[h].map((c, i) => [i, works.get(norm(c))]).filter(x => x[1]);
      if (fi < 0 || cols.length < 2 || rows[h].some(c => ['work', 'workitem', 'task', 'activity'].includes(norm(c)))) continue;
      const out = [['Floor', 'Work', 'Status', 'Progress %']];
      rows.slice(h + 1).forEach(r => {
        if (!clean(r[fi]) || /^ex\.?($|[\s:])/i.test(clean(r[0]))) return;
        cols.forEach(([i, w]) => { const v = clean(r[i]); if (v) { const isNum = /^\d+(\.\d+)?\s*%?$/.test(v); out.push([r[fi], w, isNum ? '' : v, isNum ? v : '']); } });
      });
      return out;
    }
    return null;
  }

  // applies records to copies of the data; nothing changes until the caller saves the result
  function plan(target, mode, current, read_) {
    const t = TARGETS[target], bad = read_.bad.slice(); let added = 0, updated = 0;
    const next = JSON.parse(JSON.stringify(current || []));
    if (t.floors) {
      read_.records.forEach(({ line, rec }) => {
        const floor = next.find(f => floorKey(f.key) === floorKey(rec.floor));
        const task = floor && floor.tasks.find(x => norm(x.work) === norm(rec.work));
        if (!task) return bad.push({ line, why: floor ? 'Unknown work "' + rec.work + '"' : 'Unknown floor "' + rec.floor + '"' });
        if (rec.status === undefined && rec.progress === undefined) return bad.push({ line, why: 'No status or progress' });
        const v = { status: rec.status, progress: rec.progress }; if (v.progress === undefined) delete v.progress; link(v);
        if (v.status === 'In-Progress' && rec.progress === undefined && task.progress > 0 && task.progress < 100) v.progress = task.progress;
        Object.assign(task, v); updated++;
        floor.overall = ApexStatus.overall(floor.tasks);
      });
      return { next, added, updated, bad };
    }
    const list = mode === 'replace' ? [] : next;
    const id = o => t.key.map(k => k === 'floor' ? floorKey(o[k]) : norm(o[k])).join('|');
    const index = new Map(list.map(o => [id(o), o]));
    read_.records.forEach(({ rec }) => {
      const r = Object.assign({}, rec); if (t.fields.some(f => f.type === 'pct')) link(r);
      let o = index.get(id(r));
      if (o) { if (rec.progress === undefined && r.status === 'In-Progress' && o.progress > 0 && o.progress < 100) delete r.progress; Object.assign(o, r); updated++; }
      else { o = {}; t.fields.forEach(f => { o[f.k] = f.type === 'pct' || f.type === 'num' ? 0 : f.type === 'status' ? STATUS[0] : ''; }); Object.assign(o, r); if (target === 'materials' || target === 'visits') o.no = String(list.length + 1); list.push(o); index.set(id(o), o); added++; }
      if (target === 'materials') o.balance = Math.max(0, (Number(o.qtyRequired) || 0) - (Number(o.qtyReceived) || 0));
    });
    return { next: list, added, updated, bad };
  }

  const api = { TARGETS, parseCsv, detect, read, plan, widen };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.GSheetImport = api;

  // ---------- screen (inside Data Manager) ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const s = { link: '', target: 'flats', mode: 'merge', rows: null, header: 0, map: {}, note: '', busy: false };
  api.mount = function (el, ctx) {
    const t = TARGETS[s.target];
    const current = () => t.floors ? ctx.data()[t.floors] : t.list === 'workforce' ? ctx.extras().workforce : ctx.data()[t.list];
    const opt = (v, label, sel) => '<option value="' + v + '"' + (v === sel ? ' selected' : '') + '>' + esc(label) + '</option>';
    let h = '<p class="card-sub">Copy data from an existing Google Sheet into the ERP database. One sheet tab at a time. In Google Sheets: Share &gt; Anyone with the link &gt; Viewer, open the tab you want, then copy the address.</p>' +
      '<div class="dm-form"><label>Google Sheet link<input type="url" id="gi-link" value="' + esc(s.link) + '" placeholder="https://docs.google.com/spreadsheets/d/..."></label>' +
      '<label>Import into<select id="gi-target">' + Object.keys(TARGETS).map(k => opt(k, TARGETS[k].label, s.target)).join('') + '</select></label>' +
      (t.floors ? '' : '<label>How<select id="gi-mode">' + opt('merge', 'Add new and update matching rows', s.mode) + opt('replace', 'Replace all rows in this section', s.mode) + '</select></label>') +
      '</div><div class="dm-bar" style="margin-top:10px"><button type="button" class="btn btn-primary" id="gi-load"' + (s.busy ? ' disabled' : '') + '>' + (s.busy ? 'Reading...' : 'Read sheet') + '</button><span class="card-sub" id="gi-note">' + esc(s.note) + '</span></div>';
    let result = null;
    if (s.rows) {
      const head = s.rows[s.header] || [];
      const parsed = read(s.target, s.rows, s.header, s.map);
      const missing = t.need.filter(k => s.map[k] === undefined);
      result = missing.length ? null : plan(s.target, t.floors ? 'merge' : s.mode, current(), parsed);
      h += '<div class="dm-form"><label>Heading row<input type="number" id="gi-header" min="1" max="' + s.rows.length + '" value="' + (s.header + 1) + '"></label>' +
        t.fields.map(f => '<label>' + esc(f.label) + (t.need.includes(f.k) ? ' *' : '') + '<select data-map="' + f.k + '">' + opt('', '- not in sheet -', s.map[f.k] === undefined ? '' : String(s.map[f.k])) + head.map((c, i) => opt(String(i), c || 'Column ' + (i + 1), String(s.map[f.k]))).join('') + '</select></label>').join('') + '</div>';
      if (!result) h += '<p class="card-sub">Choose a column for: ' + missing.join(', ') + '</p>';
      else {
        const shown = t.fields.filter(f => s.map[f.k] !== undefined);
        h += '<p id="gi-summary"><b>' + result.added + '</b> to add · <b>' + result.updated + '</b> to update · <b>' + result.bad.length + '</b> skipped</p>' +
          (result.bad.length ? '<p class="card-sub">' + result.bad.slice(0, 8).map(b => 'Row ' + b.line + ': ' + esc(b.why)).join('<br>') + '</p>' : '') +
          '<div class="table-wrap"><table class="dm-table"><thead><tr>' + shown.map(f => '<th>' + esc(f.label) + '</th>').join('') + '</tr></thead><tbody>' + parsed.records.slice(0, 10).map(x => '<tr>' + shown.map(f => '<td>' + esc(x.rec[f.k]) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' +
          '<div class="dm-bar" style="margin-top:10px"><button type="button" class="btn btn-primary" id="gi-apply"' + (result.added + result.updated ? '' : ' disabled') + '>Import into ERP</button></div>';
      }
    }
    el.innerHTML = h;
    const again = () => api.mount(el, ctx);
    const $ = q => el.querySelector(q);
    $('#gi-link').oninput = e => { s.link = e.target.value; s.rows = null; };
    $('#gi-link').onchange = () => { s.note = ''; };
    $('#gi-target').onchange = e => { s.target = e.target.value; if (s.rows) prepare(); again(); };
    if ($('#gi-mode')) $('#gi-mode').onchange = e => { s.mode = e.target.value; again(); };
    if ($('#gi-header')) $('#gi-header').onchange = e => { s.header = Math.max(0, Math.min(s.rows.length - 1, (parseInt(e.target.value, 10) || 1) - 1)); s.map = {}; const head = s.rows[s.header]; t.fields.forEach(f => { const j = head.findIndex(c => names(f).includes(norm(c))); if (j >= 0) s.map[f.k] = j; }); again(); };
    el.querySelectorAll('[data-map]').forEach(x => { x.onchange = () => { if (x.value === '') delete s.map[x.dataset.map]; else s.map[x.dataset.map] = Number(x.value); again(); }; });
    function prepare() { const tg = TARGETS[s.target]; s.rows = (tg.floors && widen(s.target, s.raw, ctx.data()[tg.floors])) || s.raw; Object.assign(s, pick(s.rows)); }
    function pick(rows) { const d = detect(s.target, rows); return { header: d.header, map: d.map }; }
    $('#gi-load').onclick = () => {
      if (window.ErpStore.mode !== 'server') { s.note = 'Google Sheet import needs the server. Run start.bat.'; return again(); }
      s.busy = true; s.note = ''; s.rows = null; again();
      fetch('/api/gsheet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ link: s.link }) })
        .then(r => r.json().then(j => { if (!r.ok) throw new Error(j.error || 'Could not read the sheet'); return j; }))
        .then(j => { const rows = parseCsv(j.csv); if (!rows.length) throw new Error('The sheet tab is empty.'); s.raw = rows.slice(0, 5000); prepare(); s.note = rows.length + ' rows read' + (rows.length > 5000 ? ' (first 5000 used)' : ''); })
        .catch(e => { s.note = e.message; })
        .then(() => { s.busy = false; if (el.isConnected) api.mount(el, ctx); });
    };
    if ($('#gi-apply')) $('#gi-apply').onclick = () => {
      if (!ctx.allowed()) { ctx.toast('Your role cannot import data.'); return; }
      if (!window.confirm('Import into ' + t.label + (s.mode === 'replace' && !t.floors ? ' and REPLACE all its rows' : '') + '? A backup is made first.')) return;
      $('#gi-apply').disabled = true;
      window.MuscatERP.saveAll(true);
      window.ErpStore.flush().then(() => window.ErpStore.createBackup()).then(() => {
        const done = plan(s.target, t.floors ? 'merge' : s.mode, current(), read(s.target, s.rows, s.header, s.map));
        if (t.list === 'workforce') ctx.extras().workforce.splice(0, Infinity, ...done.next); else ctx.data()[t.floors || t.list] = done.next;
        ctx.log('Google Sheet Import', t.label, s.mode === 'replace' && !t.floors ? 'replace' : 'merge', '', done.added + ' added, ' + done.updated + ' updated, ' + done.bad.length + ' skipped');
        ctx.commit(); s.rows = null; s.note = 'Imported: ' + done.added + ' added, ' + done.updated + ' updated, ' + done.bad.length + ' skipped.'; api.mount(el, ctx);
      }).catch(() => { s.note = 'Backup failed, so nothing was imported.'; api.mount(el, ctx); });
    };
  };
})(typeof window === 'object' ? window : this);
