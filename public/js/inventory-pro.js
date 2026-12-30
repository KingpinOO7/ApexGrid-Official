/* InventoryPro - canonical per-building stock register. The BOQ Live Stock view reads its receipts and issues. */
(function (root) {
  'use strict';
  var KEY = 'erp_inventory_pro';
  var D = { items: [], moves: [] };
  var pendingMoves = {};
  function scopedKey(name) { var b = root.ERPBuilding || 'b1'; return b === 'b1' ? name : b + '__' + name; }
  function today() { try { return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' }); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function n3(x) { return (Number(x) || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }); }
  function qtyFmt(x) { return (Number(x) || 0).toLocaleString('en-US', { maximumFractionDigits: 3 }); }
  function load() { try { var r = root.ErpStore && root.ErpStore.kv.getItem(KEY); if (r) { var p = JSON.parse(r); D.items = Array.isArray(p.items) ? p.items : []; D.moves = Array.isArray(p.moves) ? p.moves : []; D.items.forEach(function (it) { var valid = D.moves.filter(function (m) { return m.id === it.id && (m.type === 'IN' || m.type === 'OUT') && Number.isFinite(Number(m.qty)) && Number(m.qty) > 0; }); var ledgerQty = valid.reduce(function (sum, m) { return sum + (m.type === 'IN' ? Number(m.qty) : -Number(m.qty)); }, 0); var snapshotQty = Number(it.qty) || 0; var delta = Math.round((snapshotQty - ledgerQty) * 1000) / 1000; if (Math.abs(delta) >= 0.001) D.moves.push({ date: today(), id: it.id, type: delta > 0 ? 'IN' : 'OUT', qty: Math.abs(delta), note: valid.length ? 'Opening stock reconciliation (legacy snapshot)' : 'Opening stock (legacy migration)' }); }); } } catch (e) { /* empty */ } }
  function save() { try { root.ErpStore && root.ErpStore.kv.setItem(KEY, JSON.stringify(D)); } catch (e) { /* ignore */ } }
  function num(v, name) { var x = Number(v); if (!isFinite(x) || x < 0) throw new Error(name + ' must be a number, zero or more'); return Math.round(x * 1000) / 1000; }
  function find(id) { return D.items.filter(function (i) { return i.id === id || String(i.code).toLowerCase() === String(id).toLowerCase(); })[0]; }
  function activeItems() { return D.items.filter(function (i) { return i.active !== false; }); }
  function status(i) { return i.qty <= 0 ? 'Out' : (i.min > 0 && i.qty <= i.min ? 'Low' : 'OK'); }
  var BOQ_CATEGORIES = ['none','concrete','rebar','cement','blocks','sand','tiles','paint','conduit','windows','doors'];
  function addItem(o) {
    var name = String(o.name || '').trim(); if (!name) throw new Error('Item name is required');
    var code = String(o.code || '').trim() || ('ITM-' + String(D.items.length + 1).padStart(3, '0'));
    if (D.items.some(function (i) { return String(i.code).toLowerCase() === code.toLowerCase(); })) throw new Error('Item code ' + code + ' already exists');
    if (D.items.some(function (i) { return i.name.toLowerCase() === name.toLowerCase(); })) throw new Error('Item "' + name + '" already exists. Use Receive to add stock.');
    var category = String(o.boqCategory || '').trim(); if (category && BOQ_CATEGORIES.indexOf(category) < 0) throw new Error('Invalid BOQ stock category');
    var it = { id: 'i' + Date.now().toString(36) + D.items.length, code: code, name: name, boqCategory: category, unit: String(o.unit || 'pcs').trim() || 'pcs', qty: num(o.qty || 0, 'Quantity'), min: num(o.min || 0, 'Minimum level'), price: num(o.price || 0, 'Unit price'), supplier: String(o.supplier || '').trim(), active: true };
    D.items.push(it); if (it.qty > 0) D.moves.push({ date: today(), id: it.id, type: 'IN', qty: it.qty, note: 'Opening stock' }); save(); return it;
  }
  function addMany(text) {   // one item per line: name, unit, qty, min, price, optional BOQ category
    var added = [], bad = [];
    String(text || '').split(/\r?\n/).forEach(function (line, ln) { line = line.trim(); if (!line) return; var p = line.split(/[,;\t]/).map(function (x) { return x.trim(); });
      try { added.push(addItem({ name: p[0], unit: p[1], qty: p[2] || 0, min: p[3] || 0, price: p[4] || 0, boqCategory: p[5] || '' })); } catch (e) { bad.push('Line ' + (ln + 1) + ': ' + e.message); } });
    return { added: added, bad: bad };
  }
  function move(id, type, q, note) {
    var it = find(id); if (!it || it.active === false) throw new Error('Active item not found'); q = num(q, 'Quantity'); if (!(q > 0)) throw new Error('Quantity must be more than zero');
    if (type !== 'IN' && type !== 'OUT') throw new Error('Movement must be Receive Stock or Issue to Site');
    if (type === 'OUT' && q > it.qty) throw new Error('Only ' + qtyFmt(it.qty) + ' ' + it.unit + ' of ' + it.name + ' in stock');
    it.qty = Math.round((it.qty + (type === 'IN' ? q : -q)) * 1000) / 1000; D.moves.push({ date: today(), id: it.id, type: type, qty: q, note: String(note || '') }); save(); return it;
  }
  function pendingKey(building, id) { return 'erp.pending.stock.move.v1:' + building + ':' + id; }
  function readPending(building, id) {
    var k = pendingKey(building, id), value = pendingMoves[k];
    if (!value) { try { value = root.sessionStorage && root.sessionStorage.getItem(k); value = value ? JSON.parse(value) : null; } catch (e) { value = null; } }
    return value || null;
  }
  function writePending(building, id, value) {
    var k = pendingKey(building, id); pendingMoves[k] = value;
    try { if (root.sessionStorage) root.sessionStorage.setItem(k, JSON.stringify(value)); } catch (e) { /* in-memory retry remains available */ }
  }
  function clearPending(building, id) {
    var k = pendingKey(building, id); delete pendingMoves[k];
    try { if (root.sessionStorage) root.sessionStorage.removeItem(k); } catch (e) { /* ignore */ }
  }
  function moveRemote(id, type, qty, note, requestId) {
    var q = num(qty, 'Quantity'); if (!(q > 0)) return Promise.reject(new Error('Quantity must be more than zero'));
    var it = find(id); if (!it || it.active === false) return Promise.reject(new Error('Active item not found'));
    if (type !== 'IN' && type !== 'OUT') return Promise.reject(new Error('Movement must be Receive Stock or Issue to Site'));
    var noteText = String(note || ''), reqId = String(requestId || '').trim();
    if (!root.ErpStore || root.ErpStore.mode !== 'server') {
      if (reqId) return Promise.reject(new Error('Receiving against a requisition requires the shared server connection'));
      if (type === 'OUT' && q > it.qty) return Promise.reject(new Error('Only ' + qtyFmt(it.qty) + ' ' + it.unit + ' of ' + it.name + ' in stock'));
      try { return Promise.resolve(move(id, type, q, noteText)); } catch (e) { return Promise.reject(e); }
    }
    var building = root.ERPBuilding || 'b1', pending = readPending(building, id);
    if (pending && (pending.type !== type || Number(pending.qty) !== q || pending.note !== noteText || String(pending.requestId || '') !== reqId)) return Promise.reject(new Error('An earlier stock movement is awaiting confirmation. Retry it with the same quantity, requisition ID and note before starting another movement for this item.'));
    if (!pending) {
      pending = { movementId: root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : ('move-' + Date.now() + '-' + Math.random().toString(36).slice(2)), type: type, qty: q, note: noteText, requestId: reqId };
      writePending(building, id, pending);
    }
    return fetch('/api/inventory/move', { method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body:JSON.stringify({building:building,itemId:id,type:type,qty:q,note:noteText,requestId:reqId,movementId:pending.movementId}) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var error = new Error(j.error || 'Stock movement failed'); error.status = r.status; throw error; } return j; }); })
      .then(function (result) {
        var keys = [scopedKey(KEY)]; if (reqId) keys.push(scopedKey('muscat_erp_state_v1'));
        return Promise.all(keys.map(function (key) { return root.ErpStore.refresh(key); })).then(function () {
          load(); if (reqId && root.MuscatERP && root.MuscatERP.refreshFromStore) root.MuscatERP.refreshFromStore();
          clearPending(building, id); return find(id) || result.item;
        });
      }).catch(function (error) { if ([400,403,404,422].includes(error.status)) clearPending(building, id); throw error; });
  }
  function remove(id) { var it = find(id); if (!it || it.active === false) return false; it.active = false; it.archivedAt = today(); save(); return true; }
  function totals() { var v = 0, low = 0, out = 0; activeItems().forEach(function (i) { v += i.qty * i.price; var s = status(i); if (s === 'Low') low++; else if (s === 'Out') out++; }); return { items: D.items.length, value: v, low: low, out: out }; }
  var API = { D: D, load: load, save: save, addItem: addItem, addMany: addMany, move: move, moveRemote: moveRemote, remove: remove, status: status, totals: totals, find: find, items: function () { return activeItems().slice(); }, _reset: function () { D.items = []; D.moves = []; } };
  root.InventoryPro = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (!root.document) return;

  // ---------- UI ----------
  var host = null, $ = function (s) { return host.querySelector(s); };
  function canWrite() { try { return !(root.MuscatERP && root.MuscatERP.canPerform) || root.MuscatERP.canPerform('procurement', 'work', true) !== false; } catch (e) { return true; } }
  function say(t, bad) { var m = $('#ip-msg'); if (m) { m.textContent = t; m.style.color = bad ? '#ef4444' : '#22c55e'; } }
  function savedMessage(message) {
    if (!root.ErpStore || root.ErpStore.mode === 'local') { say(message + ' Saved only in this browser; shared server sync is unavailable.', true); return; }
    if (!root.ErpStore.flush) { say(message, false); return; }
    root.ErpStore.flush().then(function (errors) {
      if (errors && errors.length) {
        say('Stock change was not confirmed on the server: ' + errors.join(' · '), true);
        if (root.ErpStore.refresh) root.ErpStore.refresh(scopedKey(KEY)).then(function () { load(); render(); }).catch(function () {});
      } else say(message + ' Saved to the server.', false);
    }).catch(function (e) { say('Stock save could not be confirmed: ' + e.message, true); });
  }
  function guard(fn) { return function () { if (!canWrite()) { say('You do not have rights to change stock.', true); return; } try { fn(); } catch (e) { say(e.message, true); } }; }
  function val(id) { var e = $('#' + id); return e ? e.value : ''; }
  function render() {
    var t = totals();
    var productList = root.document.getElementById('erp-stock-products');
    if (productList) productList.innerHTML = activeItems().map(function (i) { return '<option value="' + esc(i.name) + '">' + esc(i.code) + ' · ' + esc(i.unit) + '</option>'; }).join('');
    $('#ip-kpi').innerHTML = '<div class="kv-item"><span>Items</span><b class="mono">' + t.items + '</b></div><div class="kv-item"><span>Stock value (OMR)</span><b class="mono">' + n3(t.value) + '</b></div><div class="kv-item"><span>Low stock</span><b class="mono" style="color:' + (t.low ? '#f59e0b' : '') + '">' + t.low + '</b></div><div class="kv-item"><span>Out of stock</span><b class="mono" style="color:' + (t.out ? '#ef4444' : '') + '">' + t.out + '</b></div>';
    $('#ip-tbody').innerHTML = activeItems().length ? activeItems().map(function (i) { var s = status(i), pending = readPending(root.ERPBuilding || 'b1', i.id);
      return '<tr><td class="mono">' + esc(i.code) + '</td><td style="font-weight:600">' + esc(i.name) + '</td><td>' + esc(i.unit) + '</td><td class="num mono">' + qtyFmt(i.qty) + '</td><td class="num mono">' + qtyFmt(i.min) + '</td><td class="num mono">' + n3(i.price) + '</td><td class="num mono">' + n3(i.qty * i.price) + '</td><td class="' + (s === 'OK' ? 'bim-ok' : s === 'Low' ? 'bim-warn' : 'bim-low') + '">' + s + '</td>' +
        '<td style="white-space:nowrap"><input type="number" min="0" step="any" class="search-input mono ip-q" data-id="' + i.id + '" placeholder="Qty" value="' + (pending ? esc(pending.qty) : '') + '" style="width:80px" aria-label="Quantity for ' + esc(i.name) + '"> <input type="text" class="search-input ip-request-id" data-request-id="' + i.id + '" placeholder="Approved line ID (e.g. MR-…:0)" value="' + (pending ? esc(pending.requestId || '') : '') + '" style="width:170px" aria-label="Approved requisition line ID"> <input type="text" class="search-input ip-note" data-note="' + i.id + '" placeholder="Site / delivery note" value="' + (pending ? esc(pending.note || '') : '') + '" style="width:140px" aria-label="Site or delivery note"> <button type="button" class="btn" data-act="IN" data-id="' + i.id + '">Receive Stock</button> <button type="button" class="btn" data-act="OUT" data-id="' + i.id + '">Issue to Site</button> <button type="button" class="btn" data-act="ORD" data-id="' + i.id + '">Reorder</button> <button type="button" class="btn" data-act="DEL" data-id="' + i.id + '" aria-label="Archive ' + esc(i.name) + '">Archive</button></td></tr>'; }).join('')
      : '<tr><td colspan="9" class="empty-state">No items yet. Add your first product above.</td></tr>';
    $('#ip-moves').innerHTML = D.moves.slice(-30).reverse().map(function (m) { var it = find(m.id); return '<tr><td>' + m.date + '</td><td>' + esc(it ? it.name : '(deleted)') + '</td><td class="' + (m.type === 'IN' ? 'bim-ok' : 'bim-warn') + '">' + (m.type === 'IN' ? 'Received' : 'Issued') + '</td><td class="num mono">' + qtyFmt(m.qty) + '</td><td>' + esc(m.note) + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="empty-state">No movements yet.</td></tr>';
    root.document.dispatchEvent(new Event('inventorypro-updated'));
    host.querySelectorAll('[data-act]').forEach(function (b) { b.addEventListener('click', guard(function () {
      var id = b.dataset.id, a = b.dataset.act, q = (host.querySelector('.ip-q[data-id="' + id + '"]') || {}).value, it = find(id);
      if (a === 'DEL') { if (readPending(root.ERPBuilding || 'b1', id)) { say('A stock movement is awaiting confirmation. Resolve it before archiving this item.', true); return; } if (root.confirm && !root.confirm('Archive ' + it.name + '? Its movement history will be retained.')) return; remove(id); render(); savedMessage('Item archived; stock history retained.'); return; }
      if (a === 'ORD') { order(it); return; }
      var requestEl = host.querySelector('.ip-request-id[data-request-id="' + id + '"]');
      var noteEl = host.querySelector('.ip-note[data-note="' + id + '"]');
      var requestId = a === 'IN' && requestEl ? requestEl.value.trim() : '';
      var note = noteEl ? noteEl.value.trim() : '';
      b.disabled = true;
      moveRemote(id, a, q, note || (a === 'IN' ? 'Delivery' : 'Issued to site'), requestId).then(function (updated) {
        load(); render();
        say((a === 'IN' ? 'Received ' : 'Issued ') + qtyFmt(q) + ' ' + updated.unit + ' of ' + updated.name + '. Stock now ' + qtyFmt(updated.qty) + (requestId ? '; requisition balance updated.' : '') + (root.ErpStore && root.ErpStore.mode === 'server' ? ' Saved to server.' : ' Saved in this browser only.'));
      }).catch(function (e) { say(e.message, true); if (/earlier stock movement/.test(e.message)) { load(); render(); } }).finally(function () { b.disabled = false; });
      return;
    })); });
  }
  function order(it) {
    var item = root.document.getElementById('erp-mr-item'), qty = root.document.getElementById('erp-mr-qty'); if (!item || !qty) { say('Requisition form not found.', true); return; }
    var need = Math.max(Math.ceil((it.min * 2) - it.qty), 1);
    item.value = it.name; qty.value = need + ' ' + it.unit; [item, qty].forEach(function (e) { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
    item.scrollIntoView({ behavior: 'smooth', block: 'center' }); say('Requisition pre-filled: ' + it.name + ' · ' + need + ' ' + it.unit);
  }
  function csv() {
    var q = function (s) { var t = String(s == null ? '' : s); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    var rows = [['Code', 'Item', 'Unit', 'Quantity', 'Minimum', 'Unit price OMR', 'Value OMR', 'BOQ Category', 'Status', 'Supplier']].concat(D.items.map(function (i) { return [i.code, i.name, i.unit, i.qty, i.min, i.price.toFixed(3), (i.qty * i.price).toFixed(3), (i.boqCategory === 'none' ? 'Not linked' : (i.boqCategory || '')), status(i), i.supplier]; }));
    var blob = new Blob(['\uFEFF' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = root.document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ApexGrid_Stock_Items.csv'; root.document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function fld(id, label, html) { return '<div class="erp-field"><label for="' + id + '">' + label + '</label>' + html + '</div>'; }
  var I = function (id, type, ph, extra) { return '<input id="' + id + '" class="search-input' + (type === 'number' ? ' mono' : '') + '" type="' + type + '" placeholder="' + (ph || '') + '"' + (extra || '') + '>'; };
  function mount() {
    var anchor = root.document.getElementById('inv-card'); if (!anchor || root.document.getElementById('invpro-card')) return; load();
    host = root.document.createElement('div'); host.id = 'invpro-card'; host.className = 'glass-card card-pad';
    host.innerHTML = '<div class="toolbar" style="margin-bottom:8px"><div><h2 class="card-heading">Stock Items Register</h2><p class="card-sub">Add as many products as you need, with quantity, minimum level and price. Receive and issue stock. Values in OMR (3 decimals).</p></div><button type="button" class="btn" id="ip-csv">Export items (CSV)</button></div>' +
      '<div class="kv-grid" id="ip-kpi"></div>' +
      '<h3 class="card-heading" style="font-size:.95rem;margin-top:10px">Add a product</h3><div class="erp-form-grid">' + fld('ip-code', 'Item code (optional)', I('ip-code', 'text', 'ITM-001')) + fld('ip-name', 'Product name', I('ip-name', 'text', 'e.g. Binding wire')) + fld('ip-unit', 'Unit', I('ip-unit', 'text', 'kg, pcs, bags')) + fld('ip-boq-category', 'BOQ Live Stock Category (optional)', '<select id="ip-boq-category" class="search-input"><option value="none">Not linked</option><option value="concrete">Ready-mix concrete</option><option value="rebar">Reinforcement steel</option><option value="cement">Cement</option><option value="blocks">Concrete blocks</option><option value="sand">Sand</option><option value="tiles">Tiles</option><option value="paint">Paint</option><option value="conduit">Electrical / plumbing conduit</option><option value="windows">Windows</option><option value="doors">Doors</option></select>') +
      fld('ip-qty', 'Quantity available', I('ip-qty', 'number', '0', ' min="0" step="any"')) + fld('ip-min', 'Minimum level (low-stock alert)', I('ip-min', 'number', '0', ' min="0" step="any"')) + fld('ip-price', 'Unit price (OMR)', I('ip-price', 'number', '0.000', ' min="0" step="0.001"')) + fld('ip-sup', 'Supplier (optional)', I('ip-sup', 'text', '')) + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn" id="ip-add">Add product</button></div>' +
      '<h3 class="card-heading" style="font-size:.95rem;margin-top:12px">Add many products at once</h3><p class="card-sub">One product per line: name, unit, quantity, minimum, price, BOQ category (optional). Example: Binding wire, kg, 120, 30, 0.850, rebar</p><textarea id="ip-bulk" class="search-input" rows="4" style="width:100%" placeholder="Binding wire, kg, 120, 30, 0.850&#10;PVC pipe 4 inch, pcs, 40, 10, 2.400"></textarea>' +
      '<button type="button" class="btn" id="ip-bulk-add" style="margin-top:8px">Add all lines</button><div id="ip-msg" role="alert" style="min-height:1.3em;font-size:.82rem;margin-top:6px"></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Code</th><th>Product</th><th>Unit</th><th class="num">Quantity</th><th class="num">Minimum</th><th class="num">Price (OMR)</th><th class="num">Value (OMR)</th><th>Status</th><th>Receive / Issue</th></tr></thead><tbody id="ip-tbody"></tbody></table></div>' +
      '<h3 class="card-heading" style="font-size:.95rem;margin-top:12px">Recent movements</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Product</th><th>Type</th><th class="num">Qty</th><th>Note</th></tr></thead><tbody id="ip-moves"></tbody></table></div>';
    var inbox = root.document.createElement('section');
    inbox.id = 'ip-field-inbox'; inbox.className = 'glass-card card-pad'; inbox.style.marginTop = '14px';
    inbox.innerHTML = '<div class="toolbar"><div><h2 class="card-heading">Field Material Requests</h2><p class="card-sub">Requests submitted from the Field app. Owner/Admin may assign one approver per request; only that user or Owner/Admin can decide.</p></div><button type="button" class="btn" id="ip-field-refresh">Refresh requests</button></div><div id="ip-field-list"><p class="card-sub">Loading requests…</p></div>';
    host.appendChild(inbox);
    var productList = root.document.getElementById('erp-stock-products');
    if (!productList) { productList = root.document.createElement('datalist'); productList.id = 'erp-stock-products'; root.document.body.appendChild(productList); }
    var mrItemInput = root.document.getElementById('erp-mr-item'); if (mrItemInput) mrItemInput.setAttribute('list', 'erp-stock-products');
    anchor.parentNode.insertBefore(host, anchor.nextSibling);
    function fieldInbox() {
      var box = root.document.getElementById('ip-field-list'); if (!box) return;
      fetch('/api/field', { credentials: 'same-origin' }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Could not load Field requests'); return j; }); }).then(function (data) {
        var reqs = (data.items || []).filter(function (x) { return x.type === 'material'; });
        if (!reqs.length) { box.innerHTML = '<p class="card-sub">No Field material requests found.</p>'; return; }
        box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Submitted</th><th>Requester</th><th>Building / Stage / Floor</th><th>Material</th><th>Quantity</th><th>Status</th><th>Decision</th></tr></thead><tbody>' + reqs.map(function (x) {
          var building = (data.buildings || []).find(function (b) { return b.id === x.building; });
          var action = x.status === 'Pending' && x.canApprove ? '<button class="btn" data-field-decision="approve" data-field-id="' + esc(x.id) + '">Approve</button> <button class="btn" data-field-decision="reject" data-field-id="' + esc(x.id) + '">Reject</button>' : (x.status === 'Pending' ? 'Waiting for assigned approver' : '—');
          if (x.status === 'Pending' && data.canAssign) { var users = x.approverOptions || []; action += '<div style="display:flex;gap:4px;margin-top:5px"><select class="select-input" data-field-approver="' + esc(x.id) + '"><option value="">Assign approver…</option>' + users.map(function(u){return '<option value="'+esc(u.id)+'" '+(x.approverId===u.id?'selected':'')+'>'+esc(u.name)+' · '+esc(u.role)+'</option>';}).join('') + '</select><button class="btn" data-field-assign="' + esc(x.id) + '">Assign</button></div>'; }
          return '<tr><td>' + esc(String(x.at || '').replace('T', ' ').slice(0, 16)) + '</td><td>' + esc(x.by || '') + '</td><td>' + esc(building ? building.name : x.building) + ' / ' + esc(x.stage === 'stage2Floors' ? 'Stage 2 — Finishing' : 'Stage 1 — Civil') + ' / ' + esc(x.floorTitle || '') + '</td><td>' + esc(x.item || '') + '</td><td class="mono">' + esc(x.qty) + ' ' + esc(x.unit || '') + '</td><td>' + esc(x.status || '') + '<br><small>Approver: ' + esc(x.approverName || 'Not assigned') + '</small></td><td style="white-space:nowrap">' + action + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      }).catch(function (e) { box.innerHTML = '<p class="card-sub">' + esc(e.message) + '</p>'; });
    }
    inbox.addEventListener('click', function (ev) {
      var assign = ev.target.closest && ev.target.closest('[data-field-assign]');
      if (assign) { var sel = inbox.querySelector('[data-field-approver="' + assign.dataset.fieldAssign + '"]'); if (!sel || !sel.value) { say('Choose an approver first.', true); return; } assign.disabled = true; fetch('/api/field/assign', { method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id:assign.dataset.fieldAssign, approverId:sel.value}) }).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Assignment failed');return j;});}).then(function(){say('Approver assigned.');fieldInbox();}).catch(function(e){say(e.message,true);assign.disabled=false;}); return; }
      var b = ev.target.closest && ev.target.closest('[data-field-decision]'); if (!b) return;
      b.disabled = true;
      fetch('/api/field/decide', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: b.dataset.fieldId, approve: b.dataset.fieldDecision === 'approve' }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Decision failed'); return j; }); })
        .then(function () { say('Field request ' + (b.dataset.fieldDecision === 'approve' ? 'approved.' : 'rejected.')); fieldInbox(); })
        .catch(function (e) { say(e.message, true); b.disabled = false; });
    });
    root.document.getElementById('ip-field-refresh').addEventListener('click', fieldInbox);
    root.addEventListener('focus', fieldInbox);
    root.document.addEventListener('visibilitychange', function () { if (!root.document.hidden) fieldInbox(); });
    root.setInterval(function () { if (!root.document.hidden && root.navigator.onLine) fieldInbox(); }, 30000);
    fieldInbox();
    function syncStock() { if (!root.ErpStore || !root.ErpStore.refresh || (root.ErpStore.pending && root.ErpStore.pending())) return; root.ErpStore.refresh(scopedKey(KEY)).then(function () { load(); render(); }).catch(function () { /* status chip reports storage errors */ }); }
    root.addEventListener('focus', syncStock);
    root.document.addEventListener('visibilitychange', function () { if (!root.document.hidden) syncStock(); });
    root.setInterval(function () { if (!root.document.hidden && root.navigator.onLine) syncStock(); }, 30000);
    $('#ip-csv').addEventListener('click', csv);
    $('#ip-add').addEventListener('click', guard(function () { var it = addItem({ code: val('ip-code'), name: val('ip-name'), unit: val('ip-unit'), boqCategory: val('ip-boq-category'), qty: val('ip-qty'), min: val('ip-min'), price: val('ip-price'), supplier: val('ip-sup') }); ['ip-code', 'ip-name', 'ip-unit', 'ip-qty', 'ip-min', 'ip-price', 'ip-sup'].forEach(function (i) { $('#' + i).value = ''; }); $('#ip-boq-category').value = ''; render(); savedMessage('Added ' + it.name + ' (' + it.code + ').'); }));
    $('#ip-bulk-add').addEventListener('click', guard(function () { var r = addMany(val('ip-bulk')); render(); if (!r.bad.length) $('#ip-bulk').value = ''; if (r.bad.length) say('Added ' + r.added.length + ' product(s). Problems: ' + r.bad.join(' | '), true); else savedMessage('Added ' + r.added.length + ' product(s).'); }));
    render();
  }
  function boot() { var tries = 0, t = setInterval(function () { tries++; if (root.document.getElementById('inv-card') && root.ErpStore) { clearInterval(t); mount(); } else if (tries > 80) clearInterval(t); }, 400); }
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
