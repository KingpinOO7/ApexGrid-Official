/* data-manager.js - v3.0.0 built-in data management: edit, add, delete, change history, backups. */
(function () {
  'use strict';
  const root = document.getElementById('dm-root'); if (!root) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const st = () => window.__erpBridge.getState();
  const data = () => st().data;
  const ex = () => window.MuscatERP.getExtras();
  const toast = m => window.__erpBridge.showToast(m);
  const kvGet = (k, d) => { try { return JSON.parse(window.ErpKV.getItem(k)) || d; } catch (e) { return d; } };
  const allowed = () => window.MuscatERP.canPerform('datasheet', 'work');
  const STATUS = window.ApexStatus.LIST; // B 4.10.0
  const col = (k, label, type, opts) => ({ k, label, type: type || 'text', opts });
  const taskRows = key => () => (data()[key] || []).reduce((a, f) => a.concat(f.tasks.map(t => ({ obj: t, floor: f, fixed: f.title }))), []);
  const listRows = get => () => get().map(o => ({ obj: o }));
  const taskCols = [col('work', 'Work', 'fixed'), col('status', 'Status', 'select', STATUS), col('progress', 'Progress %', 'pct')];
  const SECTIONS = {
    company: { label: 'Company', form: true, obj: () => kvGet('erp_company', {}), cols: [col('name', 'Company name'), col('address', 'Address'), col('phone', 'Phone'), col('email', 'Email'), col('cr', 'Commercial registration no.'), col('vat', 'VAT no.')] },
    project: { label: 'Project', form: true, obj: () => (data().projectDetails = data().projectDetails || {}), cols: [col('projectName', 'Project name'), col('plotNo', 'Plot'), col('location', 'Location'), col('ownerClient', 'Owner / client'), col('siteManager', 'Site manager'), col('consultant', 'Consultant'), col('projectStartDate', 'Start date (DD-Mon-YYYY)'), col('targetCompletion', 'Target completion (DD-Mon-YYYY)'), col('daysElapsed', 'Days elapsed', 'num'), col('daysRemaining', 'Days remaining', 'num')] },
    stage1: { label: 'Stage 1 Tasks', rows: taskRows('stage1Floors'), first: 'Floor', cols: taskCols },
    stage2: { label: 'Stage 2 Tasks', rows: taskRows('stage2Floors'), first: 'Floor', cols: taskCols },
    flats: { label: 'Flat Tracker', list: () => (data().flatTracker = data().flatTracker || []), cols: [col('floor', 'Floor'), col('flat', 'Flat'), col('work', 'Work'), col('status', 'Status', 'select', STATUS), col('progress', 'Progress %', 'pct'), col('team', 'Team'), col('startDate', 'Start'), col('finishDate', 'Finish'), col('remarks', 'Remarks')], blank: () => ({ floor: 'Floor 1', flat: 'Flat 101', stage: 'Stage 2 - Finishing', work: '', status: 'Not Started', progress: 0, team: '', startDate: '', finishDate: '', remarks: '' }) },
    milestones: { label: 'Milestones', list: () => (data().milestones = data().milestones || []), cols: [col('phase', 'Phase'), col('milestone', 'Milestone'), col('plannedStart', 'Planned start'), col('plannedEnd', 'Planned end'), col('actualStart', 'Actual start'), col('actualEnd', 'Actual end'), col('status', 'Status', 'select', STATUS), col('progress', 'Progress %', 'pct')], blank: () => ({ phase: 'Construction', milestone: 'New milestone', plannedStart: '', plannedEnd: '', actualStart: '', actualEnd: '', status: 'Not Started', progress: 0 }) },
    materials: { label: 'Materials', list: () => (data().materials = data().materials || []), cols: [col('floor', 'Floor'), col('flat', 'Flat'), col('workCategory', 'Category'), col('itemMaterial', 'Item'), col('unit', 'Unit'), col('qtyRequired', 'Required', 'num'), col('qtyReceived', 'Received', 'num'), col('balance', 'Balance', 'fixed'), col('status', 'Status'), col('supplier', 'Supplier'), col('expectedDate', 'Expected')], blank: () => ({ no: String(Date.now()), floor: 'Floor 1', flat: '', workCategory: '', itemMaterial: '', unit: 'Nos', qtyRequired: 0, qtyReceived: 0, balance: 0, status: 'Required', supplier: '', expectedDate: '', remarks: '' }) },
    visits: { label: 'Engineer Visits', list: () => (data().engineerVisits = data().engineerVisits || []), cols: [col('visitDate', 'Date'), col('engineerName', 'Engineer'), col('floorArea', 'Floor / area'), col('workInspected', 'Work inspected'), col('result', 'Result'), col('remarks', 'Remarks'), col('nextVisit', 'Next visit')], blank: () => ({ no: String(Date.now()), visitDate: '', engineerName: '', floorArea: '', stage: '', workInspected: '', result: '', remarks: '', nextVisit: '' }) },
    workforce: { label: 'Workforce', list: () => ex().workforce, cols: [col('trade', 'Trade'), col('type', 'Type'), col('active', 'On site', 'num'), col('output', 'Output')], blank: () => ({ trade: 'New trade', type: 'Contractor', active: 0, output: '' }) },
    gsheet: { label: 'Google Sheet Import' },
    history: { label: 'Change History' },
    backups: { label: 'Backups' }
  };
  let current = 'project', query = '', page = 0;
  const PER = 40;

  function log(section, item, field, from, to) {
    const h = kvGet('erp_changelog', []);
    h.push({ at: new Date().toISOString(), role: window.ERPUser ? window.ERPUser.name + ' (' + window.ERPUser.role + ')' : ex().role, section, item: String(item).slice(0, 80), field, from: String(from == null ? '' : from).slice(0, 120), to: String(to == null ? '' : to).slice(0, 120) });
    window.ErpKV.setItem('erp_changelog', JSON.stringify(h.slice(-1000)));
  }
  function commit() { window.__erpBridge.refreshFromEdit(); if (window.ERPCockpit) window.ERPCockpit.render(true); }

  function input(c, v, attrs) {
    if (c.type === 'select') { const o = c.opts.includes(v) || !v ? c.opts : c.opts.concat(v); return '<select ' + attrs + '>' + o.map(x => '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>'; }
    if (c.type === 'fixed') return '<span>' + esc(v) + '</span>';
    return '<input ' + attrs + (c.type === 'num' || c.type === 'pct' ? ' type="number" min="0"' + (c.type === 'pct' ? ' max="100"' : '') : ' type="text" maxlength="300"') + ' value="' + esc(v) + '" aria-label="' + esc(c.label) + '">';
  }
  const rowsFor = s => s.list ? listRows(s.list)() : s.rows();

  function render() {
    const s = SECTIONS[current];
    let h = '<h2 class="card-heading">Data Manager</h2><p class="card-sub">Edit here. Changes update the dashboard, are saved, and are listed in Change History.</p><div class="dm-bar">' +
      Object.keys(SECTIONS).map(k => '<button type="button" class="vp-btn' + (k === current ? ' active' : '') + '" data-sec="' + k + '">' + SECTIONS[k].label + '</button>').join('') +
      (s.rows || s.list ? '<input type="search" id="dm-search" placeholder="Search..." value="' + esc(query) + '">' : '') + '</div><div id="dm-body"></div>';
    root.innerHTML = h; body();
  }
  function body() {
    const s = SECTIONS[current], el = document.getElementById('dm-body');
    if (s.form) {
      const o = s.obj();
      el.innerHTML = '<div class="dm-form">' + s.cols.map(c => '<label>' + c.label + input(c, o[c.k] == null ? '' : o[c.k], 'data-k="' + c.k + '"') + '</label>').join('') + (current === 'company' ? '<label>Logo (PNG, JPG or WebP, up to 500 KB)<input type="file" id="dm-logo" accept="image/png,image/jpeg,image/webp"></label>' : '') + '</div>';
    } else if (s.rows || s.list) {
      const q = query.toLowerCase();
      const all = rowsFor(s).map((r, i) => ({ r, i })).filter(x => !q || (JSON.stringify(x.r.obj) + (x.r.fixed || '')).toLowerCase().includes(q));
      const pages = Math.max(1, Math.ceil(all.length / PER)); page = Math.min(page, pages - 1);
      el.innerHTML = '<div class="dm-bar">' + (s.blank ? '<button type="button" class="btn btn-primary" id="dm-add">Add row</button>' : '') + '<button type="button" class="btn" id="dm-export">Export CSV</button><span class="card-sub">' + all.length + ' rows · page ' + (page + 1) + ' / ' + pages + '</span><button type="button" class="vp-btn" data-page="-1">Prev</button><button type="button" class="vp-btn" data-page="1">Next</button></div><div class="table-wrap"><table class="dm-table"><thead><tr>' + (s.first ? '<th>' + s.first + '</th>' : '') + s.cols.map(c => '<th>' + c.label + '</th>').join('') + (s.blank ? '<th></th>' : '') + '</tr></thead><tbody>' +
        all.slice(page * PER, (page + 1) * PER).map(x => { const managed = current === 'materials' && !!x.r.obj.requestId; const lockedFields = ['floor','itemMaterial','unit','qtyRequired','qtyReceived','balance','status']; return '<tr data-i="' + x.i + '">' + (s.first ? '<td>' + esc(x.r.fixed) + '</td>' : '') + s.cols.map(c => '<td>' + input(c, x.r.obj[c.k] == null ? '' : x.r.obj[c.k], 'data-k="' + c.k + '"' + (managed && lockedFields.includes(c.k) ? ' disabled title="Managed by approved requisition / stock receipt"' : '')) + '</td>').join('') + (s.blank ? '<td><button type="button" class="vp-btn" data-del="1"' + (managed ? ' disabled title="Approved requisition material cannot be deleted"' : '') + '>Delete</button></td>' : '') + '</tr>'; }).join('') + '</tbody></table></div>';
    } else if (current === 'gsheet') {
      el.innerHTML = '<div></div>';
      window.GSheetImport.mount(el.firstChild, { data, extras: ex, allowed, toast, log, commit });
    } else if (current === 'history') {
      const list = kvGet('erp_changelog', []).slice().reverse();
      el.innerHTML = list.length ? '<div class="table-wrap"><table class="dm-table"><thead><tr><th>When (Muscat)</th><th>Role</th><th>Section</th><th>Item</th><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>' + list.slice(0, 200).map(e => '<tr><td>' + esc(new Date(e.at).toLocaleString('en-GB', { timeZone: 'Asia/Muscat' })) + '</td><td>' + [e.role, e.section, e.item, e.field, e.from, e.to].map(esc).join('</td><td>') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="card-sub">No changes recorded yet.</p>';
    } else {
      if (window.ErpStore.mode !== 'server') { el.innerHTML = '<p class="card-sub">Backups need the server. Run start.bat.</p>'; return; }
      el.innerHTML = '<div class="dm-bar"><button type="button" class="btn btn-primary" id="dm-backup">Make backup now</button></div><div id="dm-backups" class="card-sub">Loading...</div>';
      window.ErpStore.listBackups().then(list => { const b = document.getElementById('dm-backups'); if (!b) return; b.innerHTML = list.length ? '<table class="dm-table"><tbody>' + list.map(x => '<tr><td>' + esc(x.name) + '</td><td>' + Math.ceil(x.bytes / 1024) + ' KB</td><td><a class="btn" href="/api/backups/' + encodeURIComponent(x.name) + '" download>Download</a> <button type="button" class="btn" data-restore="' + esc(x.name) + '">Restore</button></td></tr>').join('') + '</tbody></table>' : 'No backups yet.'; }).catch(() => toast('Could not list backups'));
    }
  }

  root.addEventListener('input', e => { if (e.target.id === 'dm-search') { query = e.target.value; page = 0; body(); } });
  root.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'dm-logo') {
      const f = t.files[0]; if (!f || !allowed()) return;
      if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 512000) { toast('Logo must be PNG, JPG or WebP, up to 500 KB'); return; }
      const r = new FileReader(); r.onload = () => { const o = kvGet('erp_company', {}); o.logo = r.result; window.ErpKV.setItem('erp_company', JSON.stringify(o)); log('Company', 'Logo', 'logo', '', f.name); if (window.ERPCockpit) window.ERPCockpit.render(true); toast('Logo saved'); }; r.readAsDataURL(f); return;
    }
    const k = t.dataset && t.dataset.k; if (!k || current === 'gsheet') return;
    const s = SECTIONS[current], c = s.cols.find(x => x.k === k);
    if (!allowed()) { body(); return; }
    const tr = t.closest('tr'), entry = tr ? rowsFor(s)[+tr.dataset.i] : null, obj = entry ? entry.obj : s.obj();
    let v = t.value;
    if (c.type === 'num' || c.type === 'pct') { if (v !== '' || c.type === 'pct') { v = Number(v); if (!isFinite(v) || v < 0 || (c.type === 'pct' && v > 100)) { toast(c.label + ': enter a number' + (c.type === 'pct' ? ' from 0 to 100' : ' of 0 or more')); body(); return; } } }
    if (current === 'materials' && obj.requestId && ['floor','itemMaterial','unit','qtyRequired','qtyReceived','balance','status'].includes(k)) { toast('Approved requisition material fields are managed by the requisition and stock ledgers.'); body(); return; }
    const before = obj[k];
    obj[k] = v;
    if (c.type === 'pct') obj.status = window.ApexStatus.statusFor(v, obj.status);
    if (k === 'status' && s.cols.some(x => x.type === 'pct')) obj.progress = window.ApexStatus.progressFor(v, obj.progress);
    if (current === 'materials') obj.balance = Math.max(0, (Number(obj.qtyRequired) || 0) - (Number(obj.qtyReceived) || 0));
    if (entry && entry.floor) entry.floor.overall = window.ApexStatus.overall(entry.floor.tasks);
    if (current === 'company') window.ErpKV.setItem('erp_company', JSON.stringify(obj));
    log(s.label, entry ? [entry.fixed, obj.flat, obj.work || obj.milestone || obj.itemMaterial || obj.trade || obj.engineerName].filter(Boolean).join(' · ') : s.label, c.label, before, v);
    commit(); if (!s.form) body();
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const s = SECTIONS[current];
    if (b.dataset.sec) { current = b.dataset.sec; query = ''; page = 0; render(); }
    else if (b.dataset.page) { page = Math.max(0, page + Number(b.dataset.page)); body(); }
    else if (b.id === 'dm-add') { if (!allowed()) return; s.list().push(s.blank()); log(s.label, 'New row', 'row', '', 'added'); query = ''; page = 1e9; commit(); body(); }
    else if (b.dataset.del) { if (!allowed()) return; const i = +b.closest('tr').dataset.i; if (current === 'materials' && s.list()[i] && s.list()[i].requestId) { toast('Approved requisition material rows cannot be deleted.'); return; } if (!window.confirm('Delete this row?')) return; const gone = s.list().splice(i, 1)[0]; log(s.label, Object.values(gone).filter(Boolean).slice(0, 4).join(' · '), 'row', 'existing', 'deleted'); commit(); body(); }
    else if (b.id === 'dm-export') {
      const q = x => { let t = String(x == null ? '' : x); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
      const lines = [(s.first ? [s.first] : []).concat(s.cols.map(c => c.label))].concat(rowsFor(s).map(r => (s.first ? [r.fixed] : []).concat(s.cols.map(c => r.obj[c.k]))));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.map(l => l.map(q).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = 'erp_' + current + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    else if (b.id === 'dm-backup') { window.MuscatERP.saveAll(true); window.ErpStore.flush().then(() => window.ErpStore.createBackup()).then(r => { toast('Backup created: ' + r.name); body(); }); }
    else if (b.dataset.restore) {
      if (!window.MuscatERP.canPerform('setup', 'approve') || !window.confirm('Restore ' + b.dataset.restore + '? A safety copy of the current data is made first.')) return;
      window.ErpStore.flush().then(() => fetch('/api/restore/' + encodeURIComponent(b.dataset.restore), { method: 'POST' })).then(r => { if (!r.ok) throw new Error(); location.reload(); }).catch(() => toast('Restore failed. Your data was not changed.'));
    }
  });
  document.querySelector('.nav-tab[data-tab="manager"]').addEventListener('click', render);
  window.ERPData = { render };
})();
