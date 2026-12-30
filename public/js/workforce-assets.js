/* Workforce and asset registers. Codes are immutable and records are archived, never deleted. */
(function (w, d) {
  'use strict';
  var db = { records: [], counters: {} };
  var loaded = false;
  var editingCode = null;
  var buildingOptions = [];
  function el(id) { return d.getElementById(id); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]); }); }
  function loadBuildings() {
    return fetch('/api/buildings', { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('Could not load project/building list.'); return r.json(); }).then(function (data) {
      buildingOptions = data.buildings || [];
      ['wf-building','as-building'].forEach(function (id) { var select = el(id); if (!select) return; var prior = select.value; select.innerHTML = '<option value="">Company-wide / Unassigned</option>' + buildingOptions.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.name || b.id) + '</option>'; }).join(''); if (prior && buildingOptions.some(function (b) { return b.id === prior; })) select.value = prior; });
    });
  }
  function load() {
    return Promise.all([loadBuildings(), fetch('/api/workforce-assets', { credentials: 'same-origin' }).then(function (r) {
      if (r.status === 401) { location.reload(); return {}; } // B 4.5.22: session ended: show sign-in instead of an error
    if (!r.ok) throw new Error('Could not load workforce and asset registers (' + r.status + ').');
      return r.json();
    }).then(function (data) { db = data.value || { records: [], counters: {} }; db.records = Array.isArray(db.records) ? db.records : []; loaded = true; })]);
  }
  function createRecord(record) {
    return fetch('/api/workforce-assets', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(record) }).then(function (r) {
      return r.json().then(function (data) { if (!r.ok) throw new Error(data.error || 'Could not save record.'); return data; });
    }).then(function (data) { db.records.push(data.record); return data.record; });
  }
  function saveRecord(record) {
    if (!editingCode) return createRecord(record);
    var code = editingCode;
    return fetch('/api/workforce-assets', { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code, updates: record }) }).then(function (r) {
      return r.json().then(function (data) { if (!r.ok) throw new Error(data.error || 'Could not update record.'); return data; });
    }).then(function (data) { var i = db.records.findIndex(function (r) { return r.code === code; }); if (i >= 0) db.records[i] = data.record; editingCode = null; return data.record; });
  }
  function photo(file) {
    if (!file) { var existing = editingCode && db.records.find(function (r) { return r.code === editingCode; }); return Promise.resolve(existing ? (existing.photo || '') : ''); }
    if (!/^image\//.test(file.type)) return Promise.reject(new Error('Please select an image file.'));
    if (file.size > 12 * 1024 * 1024) return Promise.reject(new Error('Image must be 12 MB or smaller.'));
    return new Promise(function (resolve, reject) {
      var reader = new FileReader(); reader.onerror = function () { reject(new Error('Could not read image.')); };
      reader.onload = function () {
        var img = new Image(); img.onerror = function () { reject(new Error('Invalid image file.')); };
        img.onload = function () {
          var scale = Math.min(1, 1400 / Math.max(img.width, img.height));
          var c = d.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); resolve(c.toDataURL('image/jpeg', 0.82));
        }; img.src = reader.result;
      }; reader.readAsDataURL(file);
    });
  }
  function dateToday() { var d0 = new Date(); d0.setMinutes(d0.getMinutes() - d0.getTimezoneOffset()); return d0.toISOString().slice(0, 10); }
  function workerFinancial(r) { var paid = (r.payments || []).reduce(function (sum,e){ return sum + (Number(e.amount)||0); },0); var gross = r.type === 'employee' ? Number(r.salary)||0 : (Number(r.contractValue)>0 ? Number(r.contractValue) : (Number(r.rate)||0)*(Number(r.daysWorked)||0)); var basis = r.type === 'employee' ? 'Monthly salary' : (Number(r.contractValue)>0 ? 'Contract value' : 'Earned payable'); var balance = r.type === 'employee' ? '' : ' · Balance: ' + Math.max(0,gross-paid).toFixed(3) + ' OMR'; return basis + ': ' + gross.toFixed(3) + ' OMR · Paid: ' + paid.toFixed(3) + ' OMR' + balance; }
  function eventHistory(r) {
    var all = (r.attendance || []).concat(r.payments || [], r.history || []).sort(function (a,b) { return String(b.date).localeCompare(String(a.date)); }).slice(0,6);
    if (!all.length) return '<p class="card-sub">No activity recorded yet.</p>';
    return '<ul class="card-sub" style="margin:6px 0;padding-left:18px">' + all.map(function (e) { var d = e.type === 'attendance' ? ('Attendance: ' + e.status + ' · ' + e.days + ' day · ' + Number(e.payable || 0).toFixed(3) + ' OMR') : e.type === 'payment' ? ('Payment: ' + Number(e.amount || 0).toFixed(3) + ' OMR · ' + (e.reference || e.period || '')) : ('Asset: ' + e.action + (e.amount ? ' · ' + Number(e.amount).toFixed(3) + ' OMR' : '') + (e.hours ? ' · ' + e.hours + ' h' : '') + (e.litres ? ' · ' + e.litres + ' L' : '')); return '<li>' + esc(e.date) + ' · ' + esc(d) + '</li>'; }).join('') + '</ul>';
  }
  function eventControls(r) {
    var date = dateToday();
    if (r.kind === 'worker') return '<details style="margin-top:8px"><summary>Attendance &amp; payments</summary>' +
      ('<form class="wa-event" data-code="' + esc(r.code) + '" data-event-type="attendance" style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0"><input name="date" type="date" value="' + date + '" required class="search-input" aria-label="Attendance date"><select name="status" class="search-input"><option value="present">Present</option><option value="half-day">Half day</option><option value="absent">Absent</option><option value="leave">Leave</option></select><button class="btn" type="submit">Save attendance</button></form>') +
      (['employee','daily','contractor'].includes(r.type) ? '<form class="wa-event" data-code="' + esc(r.code) + '" data-event-type="payment" style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0"><input name="date" type="date" value="' + date + '" required class="search-input" aria-label="Payment date"><input name="amount" type="number" min="0.001" step="0.001" required placeholder="Amount OMR" class="search-input" style="width:120px"><input name="reference" maxlength="100" placeholder="Reference" class="search-input"><input name="period" maxlength="80" placeholder="Period / work scope" class="search-input"><button class="btn" type="submit">Record payroll / payment</button></form>' : '') + eventHistory(r) + '</details>';
    return '<details style="margin-top:8px"><summary>Maintenance &amp; usage history</summary><form class="wa-event" data-code="' + esc(r.code) + '" data-event-type="asset-log" style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0"><input name="date" type="date" value="' + date + '" required class="search-input" aria-label="Activity date"><select name="action" class="search-input"><option value="maintenance">Maintenance</option><option value="repair">Repair</option><option value="fuel">Fuel</option>' + (r.ownership === 'rented' ? '<option value="rental-payment">Rental payment</option>' : '') + '<option value="usage">Usage</option><option value="transfer">Transfer</option><option value="issue">Issue</option><option value="return">Return</option></select><input name="amount" type="number" min="0" step="0.001" placeholder="Cost OMR" class="search-input" style="width:110px"><input name="hours" type="number" min="0" step="0.1" placeholder="Hours" class="search-input" style="width:90px"><input name="litres" type="number" min="0" step="0.1" placeholder="Fuel L" class="search-input" style="width:90px"><input name="location" maxlength="160" placeholder="Location" class="search-input"><input name="custodian" maxlength="120" placeholder="Operator / custodian" class="search-input"><input name="notes" maxlength="500" placeholder="Notes" class="search-input"><button class="btn" type="submit">Save activity</button></form>' + eventHistory(r) + '</details>';
  }
  function postEvent(form) {
    if (!form.dataset.clientEventId) form.dataset.clientEventId = (w.crypto && w.crypto.randomUUID ? w.crypto.randomUUID() : ('evt-' + Date.now() + '-' + Math.random().toString(36).slice(2)));
    var payload = { code: form.dataset.code, type: form.dataset.eventType, clientEventId: form.dataset.clientEventId };
    new FormData(form).forEach(function (v,k) { payload[k] = v; });
    return fetch('/api/workforce-assets/event', { method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) { if (r.status === 409 && /Event id was already used for a different activity/.test(j.error || '')) delete form.dataset.clientEventId; throw new Error(j.error || 'Could not save activity'); } return j; }); }).then(function () { return load().then(render).then(function () { delete form.dataset.clientEventId; }); });
  }
  function photoSet(files) { var all = Array.prototype.slice.call(files || []); if (all.length > 8) return Promise.reject(new Error('Choose no more than 8 asset photos.')); var chosen = all.slice(0,8); if (!chosen.length) { var old = editingCode && db.records.find(function (r) { return r.code === editingCode; }); return Promise.resolve(old ? (old.photos || (old.photo ? [old.photo] : [])) : []); } return Promise.all(chosen.map(photo)); }
  function rows(kind) {
    var list = db.records.filter(function (r) { return r.kind === kind; });
    if (!list.length) return '<p class="card-sub">No records have been added yet.</p>';
    return '<div class="table-wrap"><table class="dm-table" style="width:100%"><thead><tr><th>Code</th><th>Photo</th><th>Name</th><th>Classification</th><th>Details</th><th>Status</th></tr></thead><tbody>' + list.map(function (r) {
      var cls = r.kind === 'worker' ? ({employee:'Company employee',contractor:'Contractor / subcontractor',daily:'Daily-wage worker'}[r.type]) : ({tool:'Tool',machine:'Machinery',vehicle:'Vehicle'}[r.type]);
      var detail = r.kind === 'worker' ? [r.trade, r.phone, (r.building ? ((buildingOptions.find(function (b) { return b.id === r.building; }) || {}).name || r.building) : 'Company-wide'), r.type === 'employee' ? ('Salary: ' + (r.salary || 0) + ' OMR/month') : ('Rate: ' + (r.rate || 0) + ' OMR/day · ' + (r.daysWorked || 0) + ' days'), workerFinancial(r), r.stage].filter(Boolean).join(' · ') : [r.ownership === 'rented' ? ('Rented from ' + (r.renter || '—') + (r.renterContact ? ' · Contact: ' + r.renterContact : '')) : 'Company-owned', r.ownership === 'rented' ? ((r.rate || 0) + ' OMR/' + (r.period || '').toLowerCase() + ' · Deposit ' + (r.deposit || 0) + ' OMR · Paid ' + (r.history || []).filter(function(e){return e.action === 'rental-payment';}).reduce(function(a,e){return a + (Number(e.amount)||0);},0).toFixed(3) + ' OMR' + (r.actualReturn ? ' · Returned ' + r.actualReturn : ' · Due ' + (r.expectedReturn || '—'))) : r.purchase, r.location, (r.building ? ((buildingOptions.find(function (b) { return b.id === r.building; }) || {}).name || r.building) : 'Company-wide'), r.stage, r.custodian, r.maintenance, r.serviceDate, r.nextServiceDate ? ('Next service: ' + r.nextServiceDate + (r.nextServiceDate <= dateToday() ? ' — SERVICE DUE' : '')) : ''].filter(Boolean).join(' · ');
      return '<tr><td class="mono"><strong>' + esc(r.code) + '</strong></td><td>' + ((r.photos && r.photos.length ? r.photos : (r.photo ? [r.photo] : [])).length ? '<div style="display:flex;gap:4px;flex-wrap:wrap">' + (r.photos && r.photos.length ? r.photos : [r.photo]).slice(0,8).map(function(src){return '<img alt="Asset photo" src="'+src+'" style="width:42px;height:42px;object-fit:cover;border-radius:8px">';}).join('') + '</div>' : '—') + '</td><td>' + esc(r.name) + '</td><td>' + esc(cls) + '</td><td>' + esc(detail) + '</td><td><button type="button" class="btn wa-edit" data-code="' + esc(r.code) + '">Edit</button> <select class="search-input wa-status" data-code="' + esc(r.code) + '">' + (r.kind === 'asset' ? ['available','assigned','maintenance','out-of-service','returned','inactive'].map(function (v) { return '<option value="' + v + '" ' + ((r.status || 'available') === v || (v === 'available' && r.status === 'active') ? 'selected' : '') + '>' + ({available:'Available',assigned:'Assigned',maintenance:'Under Maintenance','out-of-service':'Out of Service',returned:'Returned to Rental Company',inactive:'Inactive / Retired'}[v]) + '</option>'; }).join('') : ['active','inactive'].map(function (v) { return '<option value="' + v + '" ' + ((r.status || 'active') === v ? 'selected' : '') + '>' + (v === 'active' ? 'Active' : 'Inactive / Retired') + '</option>'; }).join('')) + '</select>' + eventControls(r) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  function render() { if (!loaded) { load().then(render).catch(notify); return; } el('wf-list').innerHTML = rows('worker'); el('as-list').innerHTML = rows('asset'); }
  function notify(e) { var t = el('toast'); if (t) { t.textContent = e.message || String(e); t.classList.add('show'); setTimeout(function () { t.classList.remove('show'); }, 4500); } else alert(e.message || String(e)); }
  function showForm(id, visible) { el(id).hidden = !visible; }
  function wire() {
    if (!el('wf-form')) return;
    el('wf-new').onclick = function () { editingCode = null; el('wf-form').reset(); el('wf-code').value = ''; showForm('wf-form-wrap', true); };
    el('wf-cancel').onclick = function () { editingCode = null; showForm('wf-form-wrap', false); };
    el('as-new').onclick = function () { editingCode = null; el('as-form').reset(); el('as-code').value = ''; rentalFields(); showForm('as-form-wrap', true); };
    el('as-cancel').onclick = function () { editingCode = null; showForm('as-form-wrap', false); };
    el('as-ownership').onchange = rentalFields;
    function rentalFields() { var rented = el('as-ownership').value === 'rented'; el('as-rental-fields').hidden = !rented; el('as-rental-fields').style.display = rented ? 'grid' : 'none'; el('as-owned-fields').hidden = rented; }
    el('wf-form').onsubmit = function (ev) {
      ev.preventDefault();
      var type = el('wf-type').value;
      var wasEditing = !!editingCode;
      var submit = function (img) { return saveRecord({ kind:'worker', type:type, name:el('wf-name').value.trim(), trade:el('wf-trade').value.trim(), phone:el('wf-phone').value.trim(), salary:el('wf-salary').value, rate:el('wf-rate').value, daysWorked:el('wf-days').value, contractValue:el('wf-contract-value').value, notes:el('wf-notes').value, stage:el('wf-stage').value, building:el('wf-building').value, photo:img }).then(function (record) { showForm('wf-form-wrap', false); render(); notify({message:(wasEditing ? 'Updated workforce record ' : 'Saved workforce record ') + record.code}); }); };
      photo(el('wf-photo').files[0]).then(submit).catch(notify);
    };
    el('as-form').onsubmit = function (ev) {
      ev.preventDefault(); var type = el('as-type').value; var wasEditing = !!editingCode;
      var submit = function (imgs) { var rented = el('as-ownership').value === 'rented'; return saveRecord({ kind:'asset', type:type, ownership:rented?'rented':'owned', name:el('as-name').value.trim(), serial:el('as-serial').value.trim(), photo:imgs[0] || '', photos:imgs, purchase:el('as-purchase').value, renter:el('as-renter').value, renterContact:el('as-renter-contact').value, start:el('as-start').value, expectedReturn:el('as-return').value, rate:el('as-rate').value, period:el('as-period').value, deposit:el('as-deposit').value, payment:el('as-payment').value, actualReturn:el('as-actual-return').value, location:el('as-location').value, building:el('as-building').value, stage:el('as-stage').value, custodian:el('as-custodian').value, maintenance:el('as-maintenance').value, serviceDate:el('as-service-date').value, nextServiceDate:el('as-next-service-date').value }).then(function (record) { showForm('as-form-wrap', false); render(); notify({message:(wasEditing ? 'Updated asset ' : 'Saved asset ') + record.code}); }); };
      photoSet(el('as-photo').files).then(submit).catch(notify);
    };
    d.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('.wa-edit'); if (!b) return;
      var r = db.records.find(function (x) { return x.code === b.dataset.code; }); if (!r) return;
      editingCode = r.code;
      if (r.kind === 'worker') {
        el('wf-form').reset(); el('wf-code').value = r.code; el('wf-type').value = r.type; el('wf-name').value = r.name || ''; el('wf-trade').value = r.trade || ''; el('wf-phone').value = r.phone || ''; el('wf-salary').value = r.salary || ''; el('wf-rate').value = r.rate || ''; el('wf-days').value = r.daysWorked || 0; el('wf-contract-value').value = r.contractValue || ''; el('wf-notes').value = r.notes || ''; el('wf-stage').value = r.stage || ''; el('wf-building').value = r.building || ''; showForm('wf-form-wrap', true);
      } else {
        el('as-form').reset(); el('as-code').value = r.code; el('as-type').value = r.type; el('as-ownership').value = r.ownership || 'owned'; el('as-name').value = r.name || ''; el('as-serial').value = r.serial || ''; el('as-purchase').value = r.purchase || ''; el('as-renter').value = r.renter || ''; el('as-renter-contact').value = r.renterContact || ''; el('as-start').value = r.start || ''; el('as-return').value = r.expectedReturn || ''; el('as-rate').value = r.rate || ''; el('as-period').value = r.period || 'Daily'; el('as-deposit').value = r.deposit || ''; el('as-payment').value = r.payment || ''; el('as-actual-return').value = r.actualReturn || ''; el('as-location').value = r.location || ''; el('as-building').value = r.building || ''; el('as-stage').value = r.stage || ''; el('as-custodian').value = r.custodian || ''; el('as-maintenance').value = r.maintenance || ''; el('as-service-date').value = r.serviceDate || ''; el('as-next-service-date').value = r.nextServiceDate || ''; rentalFields(); showForm('as-form-wrap', true);
      }
    });
    d.addEventListener('change', function (ev) { var t = ev.target; if (!t.classList || !t.classList.contains('wa-status')) return; var r = db.records.find(function (x) { return x.code === t.dataset.code; }); if (!r) return; fetch('/api/workforce-assets', { method:'PATCH', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body:JSON.stringify({code:r.code,status:t.value}) }).then(function (resp) { return resp.json().then(function (j) { if (!resp.ok) throw new Error(j.error || 'Status update failed'); r.status = t.value; render(); }); }).catch(notify); });
    d.addEventListener('submit', function (ev) { var f = ev.target; if (!f.classList || !f.classList.contains('wa-event')) return; ev.preventDefault(); var b = f.querySelector('button[type=submit]'); if (b) b.disabled = true; postEvent(f).then(function () { notify({message:'Activity saved.'}); }).catch(notify).finally(function () { if (b) b.disabled = false; }); });
    var nav = d.querySelector('.nav-tab[data-tab="workforce"]'); if (nav) nav.addEventListener('click', function () { load().then(render).catch(notify); });
    var nav2 = d.querySelector('.nav-tab[data-tab="assets"]'); if (nav2) nav2.addEventListener('click', function () { load().then(render).catch(notify); });
    w.addEventListener('focus', function () { load().then(render).catch(notify); });
    d.addEventListener('visibilitychange', function () { if (!d.hidden) load().then(render).catch(notify); });
    w.setInterval(function () { if (!d.hidden && w.navigator.onLine) load().then(render).catch(function () {}); }, 30000);
  }
  function init() { wire(); load().then(render).catch(notify); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})(window, document);
