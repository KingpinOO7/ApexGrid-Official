/*
 * bim-ops.js (ApexGrid v4.5.2)
 *  - Command Center title (EN / AR)
 *  - Data Sheet "Floor % (GF-PH)" live spreadsheet edit (synced to 3D, Floor Matrix, Excel export)
 *  - Accounts: 5D Cost & Quantities / Budget Variance (OMR) + 3D Element Click-to-Inspect
 *  - Inventory: live stock table (Total Received / Stock Used / Stock Left) + Order buttons -> Material Requisition form
 * Everything runs offline. Reads the ERP through window.__erpBridge / window.MuscatERP / window.BIM3D.
 */
(function () {
  'use strict';
  var KEY = 'apex_bim';
  var B = function () { return window.__erpBridge; };
  var fmt = function (n, d) { return (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: d == null ? 0 : d, maximumFractionDigits: d == null ? 0 : d }); };
  var fmtOMR = function (n) { return (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var isAr = function () { return document.body && document.body.dir === 'rtl'; };
  var $ = function (id) { return document.getElementById(id); };
  var toast = function (m) { try { B().showToast(m); } catch (e) { /* ignore */ } };

  // ---------- Arabic dictionary additions ----------
  function addArabic() {
    if (!window.ERPi18n || !window.ERPi18n.dictionary) return;
    Object.assign(window.ERPi18n.dictionary, {
      'Command Center': 'مركز القيادة', 'Inventory': 'المخزون', 'Live Stock': 'المخزون المباشر', 'Material': 'المادة', 'Unit': 'الوحدة',
      'Total Received': 'إجمالي المستلم', 'Stock Used': 'المخزون المستخدم', 'Stock Left': 'المخزون المتبقي', 'Source': 'المصدر', 'Status': 'الحالة', 'Order': 'طلب',
      'Reset received': 'إعادة ضبط المستلم', 'Export stock (Excel)': 'تصدير المخزون (إكسل)', 'Export 5D (Excel)': 'تصدير 5D (إكسل)', 'Unit rates': 'أسعار الوحدات',
      '5D Cost & Quantities · Budget Variance (OMR)': 'التكلفة والكميات 5D · انحراف الميزانية (ر.ع.)', '3D Element Click-to-Inspect': 'فحص عنصر ثلاثي الأبعاد بالنقر',
      'Floor % (GF–PH)': 'نسب الطوابق (أرضي–بنت هاوس)', '2D → 3D Builder': 'منشئ 2D ← 3D', 'Floor': 'الطابق', 'Complete': 'مكتمل', 'Low': 'منخفض', 'Out': 'نفد', 'OK': 'جيد',
      'Day · Muscat': 'نهار · مسقط', 'Night · Muscat': 'ليل · مسقط', 'Excel': 'إكسل'
    });
  }

  function setTitle() {
    document.title = isAr() ? 'مركز القيادة' : 'Command Center';
    var el = document.querySelector('.nav-tab[data-tab="dashboard"]'); if (el) { el.setAttribute('aria-label', isAr() ? 'مركز القيادة' : 'Command Center'); }
  }
  new MutationObserver(setTitle).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] });
  if (document.body) new MutationObserver(setTitle).observe(document.body, { attributes: true, attributeFilter: ['dir'] });

  // ---------- storage (ErpStore: server when available, localStorage otherwise) ----------
  var store = { rates: null, received: {} };
  function load() {
    try {
      var v = window.ErpStore ? window.ErpStore.get(KEY) : JSON.parse(localStorage.getItem(KEY) || 'null');
      if (v && typeof v === 'object') { store.rates = v.rates || null; store.received = v.received || {}; }
    } catch (e) { /* first run */ }
    if (store.rates && window.BIM3D) Object.assign(window.BIM3D.rates, store.rates);
  }
  function save() {
    var v = { rates: window.BIM3D ? window.BIM3D.rates : store.rates, received: store.received };
    try { if (window.ErpStore) window.ErpStore.set(KEY, v); else localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* ignore */ }
  }

  // ---------- floor progress edit ----------
  function scaleTasks(list, target) {
    // keeps the relative differences between tasks; if the floor is at 0 every task gets the target
    var cur = list.length ? list.reduce(function (a, t) { return a + (Number(t.progress) || 0); }, 0) / list.length : 0;
    list.forEach(function (t) {
      var v = cur > 0 ? Math.round((Number(t.progress) || 0) * target / cur) : target;
      t.progress = Math.max(0, Math.min(100, v));
      t.status = window.ApexStatus.statusFor(t.progress, t.status); if (t.status === 'Cancelled') t.progress = 0; // B 4.10.0
    });
  }
  function setFloorProgress(key, s1, s2) {
    var st = B().getState(), changed = false;
    [['stage1Floors', s1], ['stage2Floors', s2]].forEach(function (p) {
      if (p[1] == null || isNaN(p[1])) return;
      var f = (st.data[p[0]] || []).find(function (x) { return x.key === key; }); if (!f || !f.tasks) return;
      var t = Math.max(0, Math.min(100, Math.round(Number(p[1]))));
      // exact: if the target is reachable by scaling, iterate once more to correct rounding drift
      scaleTasks(f.tasks, t);
      f.overall = window.ApexStatus.overall(f.tasks); // B 4.10.0
      if (f.overall !== t && f.tasks.length) { f.tasks.forEach(function (x) { if (x.status === 'Cancelled') return; x.progress = t; x.status = window.ApexStatus.statusFor(t, x.status); }); f.overall = t; }
      changed = true;
    });
    if (changed) { B().refreshFromEdit(); document.dispatchEvent(new Event('bim-progress')); }
    return changed;
  }
  function floorLabel(f) { return f.key === 'GROUND FLOOR' ? 'GF' : (f.key === 'FLOOR 8' ? 'PH' : (f.shortLabel || f.key)); }

  function renderFloorSheet(wrap, metaEl, canEdit) {
    var floors = B().getFloorSummaries();
    metaEl.dataset.rowCount = String(floors.length); metaEl.dataset.filteredCount = String(floors.length);
    metaEl.textContent = 'Source: ' + B().getState().data.sourceLabel + ' · ' + floors.length + ' floors (GF–PH). Type a percentage: Stage 1 / Stage 2 tasks scale to it and the 3D building, Floor Matrix and Excel export update live.';
    wrap.innerHTML = '<table><thead><tr><th>Floor</th><th>Name</th><th class="num">Stage 1 – Civil %</th><th class="num">Stage 2 – Finishing %</th><th class="num">Floor Overall %</th><th>3D state</th></tr></thead><tbody>' +
      floors.slice().sort(function (a, b) { return order(a.key) - order(b.key); }).map(function (f) {
        return '<tr data-fk="' + esc(f.key) + '"><td style="font-weight:700;">' + esc(floorLabel(f)) + '</td><td>' + esc(f.title) + '</td>' +
          '<td class="num"><input type="number" min="0" max="100" step="1" class="sheet-cell-input sheet-cell-num" data-fs="1" value="' + f.s1Pct + '"' + (canEdit ? '' : ' disabled') + '></td>' +
          '<td class="num"><input type="number" min="0" max="100" step="1" class="sheet-cell-input sheet-cell-num" data-fs="2" value="' + f.s2Pct + '"' + (canEdit ? '' : ' disabled') + '></td>' +
          '<td class="num" data-fo>' + f.combinedPct + '%</td><td data-f3>' + state3d(f) + '</td></tr>';
      }).join('') + '</tbody></table>';
    wrap.querySelectorAll('input[data-fs]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var tr = inp.closest('tr'), key = tr.getAttribute('data-fk');
        var v = Math.max(0, Math.min(100, Math.round(Number(inp.value) || 0))); inp.value = v;
        setFloorProgress(key, inp.getAttribute('data-fs') === '1' ? v : null, inp.getAttribute('data-fs') === '2' ? v : null);
        var f = B().getFloorSummaries().find(function (x) { return x.key === key; });
        if (f) { tr.querySelector('[data-fo]').textContent = f.combinedPct + '%'; tr.querySelector('[data-f3]').textContent = state3d(f); tr.querySelector('[data-fs="1"]').value = f.s1Pct; tr.querySelector('[data-fs="2"]').value = f.s2Pct; }
      });
    });
  }
  function order(k) { return k === 'GROUND FLOOR' ? 0 : (k === 'ROOF TOP' ? 99 : (parseInt(String(k).replace(/\D/g, ''), 10) || 50)); }
  function state3d(f) { if (f.key === 'FLOOR 8' && f.combinedPct === 0) return 'Hidden (PH = 0%)'; return f.combinedPct >= 100 ? 'Complete' : (f.combinedPct > 0 ? 'Rising / finishing' : 'Not started'); }
  function floorAoa() {
    var rows = [['Floor', 'Name', 'Stage 1 %', 'Stage 2 %', 'Overall %']];
    B().getFloorSummaries().slice().sort(function (a, b) { return order(a.key) - order(b.key); }).forEach(function (f) { rows.push([floorLabel(f), f.title, f.s1Pct + '%', f.s2Pct + '%', f.combinedPct + '%']); });
    return rows;
  }

  // ---------- 5D (Accounts) ----------
  var RATE_LABELS = { concrete: 'Concrete OMR/m³', rebar: 'Rebar OMR/kg', block: 'Blockwork OMR/m²', plaster: 'Plaster OMR/m²', paint: 'Paint OMR/m²', tile: 'Tiles OMR/m²', window: 'Window OMR/no.', door: 'Door OMR/no.', mep: 'MEP OMR/m²', shop: 'Shop front OMR/no.' };
  function render5D() {
    if (!$('acc-5d-card') || !window.BIM3D || !B()) return;
    var boq; try { boq = window.BIM3D.boq(); } catch (e) { return; }
    var ov = (window.MuscatERP && window.MuscatERP.getOverview && window.MuscatERP.getOverview()) || { budget: 0, spent: 0 };
    var T = boq.totals, ev = T.earned, ac = ov.spent || 0, cpi = ac > 0 ? ev / ac : 0;
    var kp = [
      ['Approved budget', fmtOMR(ov.budget)], ['3D BOQ budget (BAC)', fmtOMR(T.bac)], ['Budget variance (Approved − BOQ)', fmtOMR(ov.budget - T.bac)],
      ['Earned value (from 3D progress)', fmtOMR(ev)], ['Actual spent (Accounts)', fmtOMR(ac)], ['Cost variance (EV − Actual)', fmtOMR(ev - ac)], ['CPI (EV ÷ Actual)', ac > 0 ? cpi.toFixed(2) : '—'], ['Forecast at completion', cpi > 0 ? fmtOMR(T.bac / cpi) : '—']
    ];
    $('acc-5d-kpi').innerHTML = kp.map(function (k) { var neg = /variance/i.test(k[0]) && String(k[1]).indexOf('-') === 0; return '<div class="kv-item"><div class="kv-label">' + k[0] + '</div><div class="kv-value mono' + (neg ? ' bim-low' : '') + '">' + k[1] + '</div></div>'; }).join('');
    $('acc-5d-floors').innerHTML = boq.floors.map(function (f) {
      var alloc = ev > 0 ? ac * f.earned / ev : 0, v = f.earned - alloc;
      return '<tr><td style="font-weight:600;">' + esc(f.tag) + ' · ' + esc(f.label) + (f.hidden ? ' (hidden, PH = 0%)' : '') + '</td><td class="num">' + fmtOMR(f.bac) + '</td><td class="num">' + fmtOMR(f.earned) + '</td><td class="num">' + f.pct.toFixed(0) + '%</td><td class="num">' + fmtOMR(alloc) + '</td><td class="num ' + (v < 0 ? 'bim-low' : 'bim-ok') + '">' + fmtOMR(v) + '</td></tr>';
    }).join('') + '<tr style="font-weight:700;"><td>Total</td><td class="num">' + fmtOMR(T.bac) + '</td><td class="num">' + fmtOMR(ev) + '</td><td class="num">' + (T.bac ? (ev / T.bac * 100).toFixed(0) : 0) + '%</td><td class="num">' + fmtOMR(ac) + '</td><td class="num ' + (ev - ac < 0 ? 'bim-low' : 'bim-ok') + '">' + fmtOMR(ev - ac) + '</td></tr>';
    $('acc-5d-items').innerHTML = Object.keys(boq.items).map(function (k) { var i = boq.items[k]; return '<tr><td>' + esc(i.item) + '</td><td>' + esc(i.unit) + '</td><td class="num">' + fmt(i.total, i.total < 100 ? 1 : 0) + '</td><td class="num">' + fmt(i.done, i.total < 100 ? 1 : 0) + '</td><td class="num">' + fmtOMR(i.costTotal) + '</td><td class="num">' + fmtOMR(i.costDone) + '</td></tr>'; }).join('');
    showInspect(window.BIM3D.lastInspect());
    boqCache = boq;
  }
  var boqCache = null;
  function showInspect(d) {
    var el = $('acc-5d-inspect'); if (!el || !d) return;
    el.innerHTML = '<b>' + esc(d.elType) + ' · ' + esc(d.name) + '</b> — ' + esc(d.level) + '<br>' + (d.dims ? 'Size: ' + esc(d.dims) + ' · ' : '') + (d.qty ? 'Qty: ' + esc(d.qty) + ' · ' : '') + 'Progress: ' + d.pct + '% (' + esc(d.status) + ')<br>5D cost: <b class="mono">' + fmtOMR(d.costOMR) + ' OMR</b> · Earned: <b class="mono">' + fmtOMR(d.earnedOMR) + ' OMR</b>';
  }
  function bindRates() {
    var host = $('acc-5d-rates'); if (!host || !window.BIM3D) return;
    host.innerHTML = Object.keys(RATE_LABELS).map(function (k) { return '<div><label for="rate-' + k + '">' + RATE_LABELS[k] + '</label><input id="rate-' + k + '" class="search-input" type="number" step="0.01" min="0" value="' + window.BIM3D.rates[k] + '"></div>'; }).join('') + '<div style="grid-column:1/-1;font-size:.7rem;color:var(--text-muted)">Default rates are planning assumptions – replace them with your contract rates.</div>';
    host.querySelectorAll('input').forEach(function (i) { i.addEventListener('change', function () { window.BIM3D.rates[i.id.replace('rate-', '')] = Math.max(0, Number(i.value) || 0); save(); render5D(); renderInventory(); }); });
    $('acc-5d-rates-btn').addEventListener('click', function () { host.style.display = host.style.display === 'none' ? 'grid' : 'none'; });
    $('acc-5d-export-btn').addEventListener('click', function () {
      if (!window.XLSX) return toast('SheetJS library not loaded.');
      render5D(); var b = boqCache; var wb = XLSX.utils.book_new();
      var a1 = [['Floor', 'BOQ budget OMR', 'Earned OMR', 'Complete %']]; b.floors.forEach(function (f) { a1.push([f.tag, +f.bac.toFixed(3), +f.earned.toFixed(3), +f.pct.toFixed(1)]); });
      var a2 = [['Item', 'Unit', 'Total qty', 'Done qty', 'Budget OMR', 'Earned OMR']]; Object.keys(b.items).forEach(function (k) { var i = b.items[k]; a2.push([i.item, i.unit, +i.total.toFixed(2), +i.done.toFixed(2), +i.costTotal.toFixed(3), +i.costDone.toFixed(3)]); });
      var a3 = [['Rate', 'OMR']]; Object.keys(window.BIM3D.rates).forEach(function (k) { a3.push([RATE_LABELS[k] || k, window.BIM3D.rates[k]]); });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a1), '5D Floors'); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a2), '5D Items'); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a3), 'Rates');
      XLSX.writeFile(wb, 'ApexGrid_5D_Budget.xlsx'); toast('Exported ApexGrid_5D_Budget.xlsx');
    });
  }

  // ---------- Inventory ----------
  var STOCK = [
    { id: 'concrete', name: 'Ready-mix concrete', unit: 'm³', from: function (i) { return i.concrete; }, re: /ready.?mix|concrete(?!\s*blocks?)/i, pack: 'm³' },
    { id: 'rebar', name: 'Reinforcement steel', unit: 'tonne', from: function (i) { return i.rebar && { total: i.rebar.total / 1000, done: i.rebar.done / 1000 }; }, re: /rebar|reinforc|steel/i, pack: 'Tonnes' },
    { id: 'cement', name: 'Cement 50 kg (mortar/plaster)', unit: 'bags', from: function (i) { return mix(i, [['block', 0.18], ['plaster', 0.12]]); }, re: /cement/i, pack: 'Bags' },
    { id: 'blocks', name: 'Concrete blocks 20 cm', unit: 'pcs', from: function (i) { return mix(i, [['block', 12.5]]); }, re: /block/i, pack: 'Pcs' },
    { id: 'sand', name: 'Plaster / mortar sand', unit: 'm³', from: function (i) { return mix(i, [['plaster', 0.025], ['block', 0.02]]); }, re: /sand/i, pack: 'm³' },
    { id: 'tiles', name: 'Floor & wall tiles', unit: 'm²', from: function (i) { return mix(i, [['tile', 1.05]]); }, re: /tile/i, pack: 'm²' },
    { id: 'paint', name: 'Paint', unit: 'litre', from: function (i) { return mix(i, [['paint', 0.28]]); }, re: /paint/i, pack: 'Litres' },
    { id: 'conduit', name: 'Electrical & plumbing conduit / pipe', unit: 'm', from: function (i) { return mix(i, [['mep', 1.8]]); }, re: /conduit|pipe|cable|piping/i, pack: 'm' },
    { id: 'windows', name: 'Aluminium windows', unit: 'no.', from: function (i) { return i.window; }, re: /window|alumin/i, pack: 'Nos' },
    { id: 'doors', name: 'Doors', unit: 'no.', from: function (i) { return i.door; }, re: /door/i, pack: 'Nos' }
  ];
  function mix(items, parts) { var t = 0, d = 0, any = false; parts.forEach(function (p) { var it = items[p[0]]; if (it) { any = true; t += it.total * p[1]; d += it.done * p[1]; } }); return any ? { total: t, done: d } : null; }
  var invRows = [];
  function renderInventory() {
    var host = $('inv-tbody'); if (!host || !window.BIM3D || !B()) return;
    var boq; try { boq = window.BIM3D.boq(); } catch (e) { return; }
    var register = window.InventoryPro ? window.InventoryPro.items() : [];
    var moves = window.InventoryPro && window.InventoryPro.D ? window.InventoryPro.D.moves : [];
    var inferred = {};
    register.forEach(function (it) { inferred[it.id] = it.boqCategory === 'none' ? '' : (it.boqCategory || window.InventoryUnits.inferBoqCategory(String(it.name || '') + ' ' + String(it.code || ''))); });
    invRows = STOCK.map(function (s) {
      var q = s.from(boq.items) || { total: 0, done: 0 };
      var linked = register.filter(function (it) { return inferred[it.id] === s.id && window.InventoryUnits.toStockQty(s.id, it.unit, 1) !== null; });
      var received = 0, issued = 0, left = 0, min = 0;
      linked.forEach(function (it) { left += window.InventoryUnits.toStockQty(s.id, it.unit, it.qty) || 0; min += window.InventoryUnits.toStockQty(s.id, it.unit, it.min) || 0; (moves || []).forEach(function (m) { if (m.id === it.id) { if (m.type === 'IN') received += window.InventoryUnits.toStockQty(s.id, it.unit, m.qty) || 0; else if (m.type === 'OUT') issued += window.InventoryUnits.toStockQty(s.id, it.unit, m.qty) || 0; } }); });
      var remain = Math.max(0, q.total - q.done), st = !linked.length ? 'Not registered' : left <= 0 ? 'Out' : (min > 0 && left <= min ? 'Low' : 'OK');
      var need = Math.max(0, remain - left), qty = need > 0 ? Math.ceil(need * 1.05) : Math.ceil(q.total * 0.1);
      return { s: s, total: q.total, used: issued, rec: received, left: left, src: linked.length ? 'Stock Items Register' : 'Not registered', st: st, qty: qty, pctUsed: received > 0 ? Math.min(100, issued / received * 100) : 0 };
    });
    var dp = function (n, u) { return u === 'tonne' || u === 'm³' ? 2 : (u === 'no.' || u === 'pcs' || u === 'bags' ? 0 : 1); };
    host.innerHTML = invRows.map(function (r, i) {
      var d = dp(0, r.s.unit);
      return '<tr><td style="font-weight:600;">' + esc(r.s.name) + '</td><td>' + esc(r.s.unit) + '</td>' +
        '<td class="num"><input type="number" min="0" step="any" class="sheet-cell-input sheet-cell-num" data-inv="' + r.s.id + '" value="' + +r.rec.toFixed(d) + '"></td>' +
        '<td class="num">' + fmt(r.used, d) + '</td><td class="num ' + (r.left <= 0 ? 'bim-low' : '') + '">' + fmt(r.left, d) + '<div class="bim-bar"><i style="width:' + r.pctUsed.toFixed(0) + '%"></i></div></td>' +
        '<td>' + r.src + '</td><td class="' + (r.st === 'OK' ? 'bim-ok' : (r.st === 'Low' ? 'bim-warn' : 'bim-low')) + '">' + r.st + '</td>' +
        '<td><button type="button" class="btn" data-order="' + i + '" title="Pre-fill the Material Requisition form">Order / Requisition</button></td></tr>';
    }).join('');
    host.querySelectorAll('[data-inv]').forEach(function (inp) { inp.disabled = true; inp.title = 'Record receipts in Stock Items Register'; });
    host.querySelectorAll('[data-order]').forEach(function (b) { b.addEventListener('click', function () { orderRow(invRows[+b.getAttribute('data-order')]); }); });
  }
  function floorCode(key) { if (key === 'GROUND FLOOR') return 'G-F'; if (key === 'FLOOR 8') return 'PH'; var m = String(key).match(/FLOOR\s*(\d+)/); return m ? m[1] + '-F' : 'G-F'; }
  function fireInput(el) { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  function orderRow(r) {
    if (!r) return; var item = $('erp-mr-item'), qty = $('erp-mr-qty'), fl = $('erp-mr-floor');
    if (!item || !qty) return toast('Requisition form not found.');
    item.value = r.s.name; qty.value = r.qty + ' ' + r.s.pack; fireInput(item); fireInput(qty);
    if (fl) { var code = floorCode(B().getState().selectedFloorKey); var opt = Array.prototype.find.call(fl.options, function (o) { return o.value === code || o.text === code; }); if (opt) { fl.value = opt.value; fireInput(fl); } }
    item.scrollIntoView({ behavior: 'smooth', block: 'center' }); try { item.focus(); } catch (e) { /* ignore */ }
    toast('Requisition pre-filled: ' + r.s.name + ' · ' + r.qty + ' ' + r.s.pack);
  }
  function bindInventory() {
    var rs = $('inv-reset-btn'), ex = $('inv-export-btn'); if (!rs) return;
    rs.addEventListener('click', function () { toast('Stock receipts and issues are managed in Stock Items Register. Use Receive Stock or Issue to Site on the product row.'); });
    ex.addEventListener('click', function () {
      if (!window.XLSX) return toast('SheetJS library not loaded.'); renderInventory();
      var a = [['Material', 'Unit', 'Total Received', 'Stock Issued', 'Stock On Hand', 'Source', 'Status']]; invRows.forEach(function (r) { a.push([r.s.name, r.s.unit, +r.rec.toFixed(2), +r.used.toFixed(2), +r.left.toFixed(2), r.src, r.st]); });
      var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), 'Inventory'); XLSX.writeFile(wb, 'ApexGrid_Inventory.xlsx'); toast('Exported ApexGrid_Inventory.xlsx');
    });
  }
  function stockSummary() { renderInventory(); return invRows.map(function (r) { return { id: r.s.id, name: r.s.name, unit: r.s.unit, received: r.rec, used: r.used, left: r.left, status: r.st, orderQty: r.qty, pack: r.s.pack }; }); }

  function refreshAll() { try { render5D(); renderInventory(); } catch (e) { console.error('[bim-ops]', e); } }

  function init() {
    addArabic(); setTitle(); load();
    bindRates(); bindInventory();
    document.addEventListener('erp-accounts-rendered', render5D);
    document.addEventListener('bim-inspect', function (e) { showInspect(e.detail); });
    document.addEventListener('bim-progress', refreshAll);
    document.addEventListener('inventorypro-updated', renderInventory);
    document.querySelectorAll('.nav-tab').forEach(function (t) { t.addEventListener('click', function () { setTimeout(refreshAll, 60); }); });
    // any ERP data change (Excel import, slider, sheet edit, Google Sheets refresh) re-applies the 3D scene: follow it
    var tmr = 0;
    document.addEventListener('bim-applied', function () { clearTimeout(tmr); tmr = setTimeout(refreshAll, 200); });
    refreshAll();
  }
  window.BIMOPS = { renderFloorSheet: renderFloorSheet, floorAoa: floorAoa, setFloorProgress: setFloorProgress, stockSummary: stockSummary, orderRow: function (id) { renderInventory(); var r = invRows.find(function (x) { return x.s.id === id; }); orderRow(r); return r; }, refresh: refreshAll, getBoq: function () { return window.BIM3D.boq(); }, floorLabel: floorLabel };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 0); }); else setTimeout(init, 0);
})();
