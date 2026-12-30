/* team.js - building switcher, portfolio, task assignment and users. */
(function () {
  'use strict';
  const me = window.ERPUser, call = window.ERPAuth.call;
  const $ = id => document.getElementById(id);
  const tabs = ['tasks', 'buildings', 'users'].map(k => document.querySelector('.nav-tab[data-tab="' + k + '"]'));
  if (!me) { tabs.concat(['tasks', 'buildings', 'users'].map(k => $('tab-' + k))).forEach(t => { if (t) t.remove(); }); return; }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const admin = me.role === 'Owner' && me.buildings === '*';
  const ROLES = window.MuscatERP.ROLES;
  const roleLabel = r => r === 'Owner' ? 'Admin' : r; // shown name only; the saved role key stays 'Owner'
  const toast = m => window.__erpBridge.showToast(m);
  const bName = id => (window.ERPBuildings.find(b => b.id === id) || { name: id }).name;
  const opts = (list, sel) => list.map(o => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + ((Array.isArray(sel) ? sel.includes(v) : sel === v) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('');
  const field = (label, html) => '<label>' + label + html + '</label>';
  const input = (n, v, type, extra) => '<input name="' + n + '" type="' + (type || 'text') + '" value="' + esc(v) + '" ' + (extra || '') + '>';
  const values = form => { const o = {}; form.querySelectorAll('[name]').forEach(e => { o[e.name] = e.dataset.multi ? e.value.split(',').filter(Boolean) : (e.multiple ? [...e.selectedOptions].map(x => x.value) : e.value); }); return o; };
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' });
  if (!admin) tabs[2].remove();
  if (Array.isArray(me.tabs) && me.role !== 'Owner') document.querySelectorAll('.nav-tab').forEach(b => { if (b.dataset.tab !== 'dashboard' && !me.tabs.includes(b.dataset.tab)) { b.classList.add('erp-tab-off'); const pg = $('tab-' + b.dataset.tab); if (pg) pg.classList.add('erp-tab-off'); } });

  // role comes from the signed-in account
  ['topbar-role-select', 'setup-role-select'].forEach(id => { const e = $(id); if (e) { e.value = me.role; e.disabled = true; } });
  $('topbar-role-select').style.display = 'none';
  $('tm-top').innerHTML = '<select id="tm-building" class="erp-role-select" aria-label="Building">' + opts(window.ERPBuildings.filter(b => !b.archived).map(b => [b.id, b.name]), window.ERPBuilding) + '</select>' +
    '<button type="button" class="btn" id="tm-me" title="Account"><span>' + esc(me.name) + '</span><small>' + esc(roleLabel(me.role)) + '</small></button>';
  // brand-new installation: the first building is not saved yet when we sign in
  const first = $('tm-building').querySelector('option[value=b1]'), own = (window.__erpBridge.getState().data.projectDetails || {}).projectName;
  if (window.ERPBuilding === 'b1' && first && (first.textContent === 'Building 1' || first.textContent === 'No building yet') && own) { first.textContent = own; window.ERPBuildings.find(b => b.id === 'b1').name = own; }
  $('tm-building').onchange = e => { window.MuscatERP.saveAll(true); window.ERPAuth.choose(e.target.value); };
  if (window.ERPBuilding !== 'b1') { const payee = $('acc-v-payee'); if (payee) payee.value = ''; }
  if (window.ERPBuilding !== 'b1') { const n = document.createElement('div'); n.className = 'tm-3dnote'; n.textContent = '3D view shows the reference 9-level model, not this building\'s shape.'; const st = document.querySelector('.viewport-stage'); if (st) st.appendChild(n); }

  const dlg = document.createElement('div'); dlg.id = 'tm-account'; dlg.hidden = true;
  dlg.innerHTML = '<form class="glass-card"><b>' + esc(me.name) + '</b><span>' + esc(me.username) + ' · ' + esc(me.role) + '</span><a href="/security.html">Two-step sign-in</a>' + field('Current password', input('current', '', 'password')) + field('New password', input('next', '', 'password')) + '<button class="btn btn-primary">Change password</button><button type="button" class="btn" data-out>Sign out</button><button type="button" class="btn" data-close>Close</button></form>';
  document.body.appendChild(dlg);
  $('tm-me').onclick = () => { dlg.hidden = false; };
  const doLogout = () => { window.MuscatERP.saveAll(true); return window.ErpStore.flush().then(() => call('/api/logout', {})).then(() => location.reload()); };
  const lo = document.createElement('button'); lo.type = 'button'; lo.className = 'btn'; lo.id = 'tm-logout'; lo.setAttribute('data-out', ''); lo.setAttribute('aria-label', 'Sign out'); lo.textContent = 'Sign out';
  $('tm-me').insertAdjacentElement('afterend', lo); lo.onclick = doLogout;
  window.ERPMe = me; document.dispatchEvent(new CustomEvent('erp-me', { detail: me }));
  dlg.onclick = e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.hidden = true; if (e.target.closest('[data-out]')) doLogout(); };
  dlg.querySelector('form').onsubmit = e => { e.preventDefault(); const f = e.target; call('/api/password', values(f)).then(() => { f.reset(); dlg.hidden = true; toast('Password changed'); }).catch(x => toast(x.message)); };

  // ---------- tasks ----------
  let tasks = [], users = [], canAssign = false, editing = null, filter = { building: 'current', status: 'open', mine: false, q: '' };
  const isOpen = t => t.status === 'Open' || t.status === 'In Progress';
  const loadTasks = () => Promise.all([call('/api/tasks'), call('/api/users')]).then(([t, u]) => { tasks = t.tasks; canAssign = t.canAssign; users = u.users; badge(); });
  function badge() { const n = tasks.filter(t => isOpen(t) && t.assignees.includes(me.id)).length; tabs[0].dataset.badge = n || ''; }
  const uName = id => (users.find(u => u.id === id) || { name: '(former user)' }).name;
  function taskForm() {
    const t = editing || { building: window.ERPBuilding, assignees: [], priority: 'Normal' };
    const able = users.filter(u => u.active !== false && (u.buildings === '*' || u.buildings.includes(t.building)));
    return '<form id="tm-taskform" class="dm-form tm-box">' + field('Task *', input('title', t.title || '', 'text', 'maxlength="120" required')) + field('Building *', '<select name="building">' + opts(window.ERPBuildings.filter(b => !b.archived).map(b => [b.id, b.name]), t.building) + '</select>') + field('Floor / flat / area', input('location', t.location || '')) +
      field('Assign to *', msel('assignees', able.map(u => [u.id, u.name + ' - ' + roleLabel(u.role)]), t.assignees, { none: 'Choose people' })) + field('Priority', '<select name="priority">' + opts(['Low', 'Normal', 'High', 'Urgent'], t.priority) + '</select>') + field('Due date', input('due', t.due || '', 'date')) + field('Details', '<textarea name="details" rows="3" maxlength="1000">' + esc(t.details || '') + '</textarea>') +
      '<div class="dm-bar"><button class="btn btn-primary">' + (t.id ? 'Save changes' : 'Assign task') + '</button>' + (t.id ? '<button type="button" class="btn" data-cancel-edit>Cancel</button>' : '') + '</div></form>';
  }
  function taskRows() {
    const q = filter.q.toLowerCase();
    const list = tasks.filter(t => (filter.building === 'all' || t.building === window.ERPBuilding) && (filter.status === 'all' || isOpen(t) === (filter.status === 'open')) && (!filter.mine || t.assignees.includes(me.id)) && (!q || (t.title + ' ' + t.location + ' ' + t.assignees.map(uName).join(' ')).toLowerCase().includes(q)))
      .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
    return '<p class="card-sub">' + list.length + ' tasks' + (list.length > 200 ? ' (first 200 shown)' : '') + '</p><div class="table-wrap"><table class="dm-table"><thead><tr><th>Task</th><th>Building / area</th><th>Assigned to</th><th>Priority</th><th>Due</th><th>Status</th><th>Latest note</th><th></th></tr></thead><tbody>' + list.slice(0, 200).map(t => {
      const late = isOpen(t) && t.due && t.due < today(), last = t.notes[t.notes.length - 1];
      return '<tr data-id="' + t.id + '"><td title="' + esc(t.details) + '"><b>' + esc(t.title) + '</b></td><td>' + esc(bName(t.building)) + (t.location ? ' · ' + esc(t.location) : '') + '</td><td>' + t.assignees.map(i => esc(uName(i))).join(', ') + '</td><td>' + t.priority + '</td><td class="' + (late ? 'tm-late' : '') + '">' + esc(t.due || '—') + (late ? ' overdue' : '') + '</td><td><select data-status>' + opts(canAssign || t.status === 'Cancelled' ? ['Open', 'In Progress', 'Done', 'Cancelled'] : ['Open', 'In Progress', 'Done'], t.status) + '</select></td><td>' + (last ? esc(last.by + ': ' + last.text) : '') + '</td><td><button type="button" class="vp-btn" data-note>Add note</button>' + (canAssign ? ' <button type="button" class="vp-btn" data-edit>Edit</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  function drawTasks() { drawTasks0(); $('tm-tasks').querySelectorAll('.tm-bsel').forEach(syncBsel); }
  function drawTasks0() {
    $('tm-tasks').innerHTML = '<h2 class="card-heading">Tasks</h2><p class="card-sub">' + (canAssign ? 'Assign work to one or several users.' : 'Tasks assigned to you.') + '</p>' + (canAssign ? taskForm() : '') +
      '<div class="dm-bar"><select data-f="building">' + opts([['current', 'This building'], ['all', 'All my buildings']], filter.building) + '</select><select data-f="status">' + opts([['open', 'Open'], ['closed', 'Closed'], ['all', 'All']], filter.status) + '</select><label><input type="checkbox" data-f="mine"' + (filter.mine ? ' checked' : '') + '> Only mine</label><input type="search" data-f="q" placeholder="Search..." value="' + esc(filter.q) + '"></div><div id="tm-list">' + taskRows() + '</div>';
  }
  const refreshTasks = () => loadTasks().then(drawTasks).catch(e => toast(e.message));
  const send = body => call('/api/tasks', body).then(() => { editing = null; return refreshTasks(); }).catch(e => { toast(e.message); });
  const tp = $('tm-tasks');
  tp.addEventListener('submit', e => { e.preventDefault(); const v = values(e.target); if (editing && editing.id) v.id = editing.id; send(v); });
  tp.addEventListener('input', e => { const k = e.target.dataset.f; if (k === 'q') { filter.q = e.target.value; $('tm-list').innerHTML = taskRows(); } });
  tp.addEventListener('change', e => {
    const k = e.target.dataset.f;
    if (k && k !== 'q') { filter[k] = k === 'mine' ? e.target.checked : e.target.value; $('tm-list').innerHTML = taskRows(); }
    else if (e.target.hasAttribute('data-status')) send({ id: e.target.closest('tr').dataset.id, status: e.target.value });
    else if (e.target.name === 'building') { editing = Object.assign({}, editing || {}, values(e.target.form), { assignees: [] }); drawTasks(); }
  });
  tp.addEventListener('click', e => {
    const tr = e.target.closest('tr[data-id]');
    if (e.target.closest('[data-cancel-edit]')) { editing = null; drawTasks(); }
    else if (tr && e.target.closest('[data-edit]')) { editing = tasks.find(t => t.id === tr.dataset.id); drawTasks(); tp.scrollIntoView(); }
    else if (tr && e.target.closest('[data-note]')) { const n = window.prompt('Note'); if (n) send({ id: tr.dataset.id, note: n }); }
  });

  // A page that cannot load says so, with a Retry button (never an empty card)
  function failCard(id, title, e, retry) {
    const msg = /fetch|network|load/i.test(e && e.message || '') ? 'The ERP server could not be reached. Check that the server window (start.bat) is open on the office PC, then try again.' : (e && e.message || 'Unknown error');
    $(id).innerHTML = '<h2 class="card-heading">' + esc(title) + '</h2><div class="tm-fail" role="alert"><b>Could not load this page.</b><span>' + esc(msg) + '</span><button type="button" class="btn btn-primary" data-retry>Retry</button></div>';
    $(id).querySelector('[data-retry]').onclick = retry;
  }

  // ---------- buildings ----------
  let editB = null, bList = [], drawings = { version: 0, list: [] };
  const dkey = id => (id === 'b1' ? '' : id + '__') + 'erp_drawings';
  const DRAW_OK = /\.(pdf|png|jpe?g|dxf)$/i, DRAW_MAX = 2 * 1024 * 1024;
  const loadDrawings = id => fetch('/api/data/' + dkey(id)).then(r => r.status === 404 ? { version: 0, value: '[]' } : r.json()).then(r => { drawings = { version: r.version || 0, list: JSON.parse(r.value || '[]') }; return drawings; });
  const saveDrawings = id => fetch('/api/data/' + dkey(id), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: JSON.stringify(drawings.list), baseVersion: drawings.version }) }).then(r => r.json().then(j => { if (!r.ok) throw new Error(j.error || 'Could not save the drawing'); drawings.version = j.version; }));
  const drawingRows = () => drawings.list.length ? drawings.list.map((d, i) => '<li data-i="' + i + '"><b>' + esc(d.name) + '</b> <small>' + Math.round(d.size / 1024) + ' KB</small> <a class="vp-btn" href="' + esc(d.data) + '" download="' + esc(d.name) + '" target="_blank" rel="noopener">View</a> <button type="button" class="vp-btn" data-draw-del>Remove</button></li>').join('') : '<li><small>No drawings attached yet.</small></li>';
  const editForm = b => {
    const d = b.details || { units: [] };
    return '<h3 class="card-heading" style="margin-top:14px">Edit ' + esc(b.name) + '</h3><form class="dm-form tm-box" data-edit="' + esc(b.id) + '">' + field('Name *', input('name', b.name, 'text', 'required maxlength="80"')) + field('Type', '<select name="type">' + opts(['Residential', 'Commercial', 'Mixed'], b.type) + '</select>') +
      field('Plot', input('plotNo', d.plotNo || '')) + field('Location', input('location', b.location || '')) + field('Owner / client', input('client', d.client || '')) + field('Budget (OMR)', input('budget', d.budget || 0, 'number', 'min="0"')) +
      (d.units.some(u => u.key === 'PENTHOUSE') ? '' : field('Add penthouse units (PH)', input('penthouse', 0, 'number', 'min="0" max="20"'))) +
      '<div class="tm-units">' + d.units.map(u => '<label class="tm-unit"><span>' + esc(u.title) + ' - flat / shop names</span><textarea data-unit="' + esc(u.key) + '" rows="2" placeholder="Names separated by commas, for example Shop A, Shop B">' + esc(u.names.join(', ')) + '</textarea></label>').join('') + '</div>' +
      '<div class="tm-field tm-draw"><span>2D drawings (PDF, PNG, JPG or DXF, up to 2 MB each)</span><ul class="tm-draw-list" id="tm-draw-list">' + drawingRows() + '</ul><input type="file" id="tm-draw-file" accept=".pdf,.png,.jpg,.jpeg,.dxf" hidden><button type="button" class="btn" id="tm-draw-add">Attach a drawing</button></div>' +
      '<div class="dm-bar"><button class="btn btn-primary">Save changes</button><button type="button" class="btn" data-cancel-b>Cancel</button></div></form>';
  };
  function drawBuildings() {
    call('/api/buildings').then(r => {
      bList = r.buildings; if (editB) editB = bList.find(x => x.id === editB.id) || null;
      $('tm-buildings').innerHTML = '<h2 class="card-heading">Buildings</h2><p class="card-sub">Each building has its own floors, flats, materials, workforce, accounts, history and 3D progress.</p>' +
        '<div class="table-wrap"><table class="dm-table"><thead><tr><th>Name</th><th>Type</th><th>Location</th><th>Floors</th><th>Flats</th><th>Stage 1</th><th>Stage 2</th><th>Open tasks</th><th></th></tr></thead><tbody>' + r.buildings.map(b => {
          const n = v => v === undefined ? '—' : v;
          return '<tr data-id="' + b.id + '"><td><b>' + esc(b.name) + '</b>' + (b.archived ? ' (archived)' : '') + (b.id === window.ERPBuilding ? ' · open' : '') + '</td><td>' + esc(b.type) + '</td><td>' + esc(b.location || '') + '</td><td>' + n(b.floors) + '</td><td>' + n(b.flats) + '</td><td>' + n(b.stage1) + (b.stage1 === undefined ? '' : '%') + '</td><td>' + n(b.stage2) + (b.stage2 === undefined ? '' : '%') + '</td><td>' + b.openTasks + '</td><td>' + (b.archived ? '' : '<button type="button" class="vp-btn" data-open>Open</button> ') + (admin ? '<button type="button" class="vp-btn" data-edit-b>Edit</button> <button type="button" class="vp-btn" data-rename>Rename</button> ' + (b.id !== 'b1' ? '<button type="button" class="vp-btn" data-archive="' + !b.archived + '">' + (b.archived ? 'Restore' : 'Archive') + '</button>' : '') : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        (admin && editB ? editForm(editB) : '') + (admin && !editB ? '<h3 class="card-heading" style="margin-top:14px">Add a building</h3><form class="dm-form tm-box">' + field('Name *', input('name', '', 'text', 'required maxlength="80"')) + field('Type', '<select name="type">' + opts(['Residential', 'Commercial', 'Mixed'], 'Residential') + '</select>') + field('Plot', input('plotNo', '')) + field('Location', input('location', '')) + field('Owner / client', input('client', '')) + field('Floors above ground', input('floors', 5, 'number', 'min="0" max="60"')) + field('Flats per floor', input('flatsPerFloor', 4, 'number', 'min="0" max="40"')) + field('Penthouse units (PH)', input('penthouse', 0, 'number', 'min="0" max="20"')) + field('Ground floor shops', input('shops', 0, 'number', 'min="0" max="100"')) + field('Budget (OMR)', input('budget', 0, 'number', 'min="0"')) + '<div class="dm-bar"><button class="btn btn-primary">Add building</button></div></form>' : '');
    }).catch(e => failCard('tm-buildings', 'Buildings', e, drawBuildings));
  }
  const reloadList = () => call('/api/me').then(m => { window.ERPBuildings = m.buildings; $('tm-building').innerHTML = opts(m.buildings.filter(b => !b.archived).map(b => [b.id, b.name]), window.ERPBuilding); drawBuildings(); });
  const bp = $('tm-buildings');
  bp.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.dataset.edit) {
      const f = e.target, id = f.dataset.edit, v = values(f), unitNames = {};
      f.querySelectorAll('textarea[data-unit]').forEach(a => { const n = a.value.split(',').map(s => s.trim()).filter(Boolean); if (n.length) unitNames[a.dataset.unit] = n; });
      const open = id === window.ERPBuilding;
      Promise.resolve(open ? window.MuscatERP.saveAll(true) : 0).then(() => open && window.ErpStore && window.ErpStore.flush ? window.ErpStore.flush() : 0)
        .then(() => call('/api/buildings', { id, name: v.name, type: v.type, details: { plotNo: v.plotNo, location: v.location, client: v.client, budget: v.budget, penthouse: v.penthouse || 0, unitNames } }))
        .then(() => { toast('Building saved'); editB = null; if (open) { location.reload(); return; } return reloadList(); }).catch(x => toast(x.message));
      return;
    }
    call('/api/buildings', values(e.target)).then(() => { toast('Building added'); return reloadList(); }).catch(x => toast(x.message)); });
  bp.addEventListener('click', e => {
    if (e.target.closest('[data-cancel-b]')) { editB = null; drawBuildings(); return; }
    if (e.target.closest('#tm-draw-add')) { $('tm-draw-file').click(); return; }
    const del = e.target.closest('[data-draw-del]');
    if (del && editB) { drawings.list.splice(Number(del.closest('li').dataset.i), 1); saveDrawings(editB.id).then(() => { $('tm-draw-list').innerHTML = drawingRows(); toast('Drawing removed'); }).catch(x => toast(x.message)); return; }
  });
  bp.addEventListener('change', e => {
    if (e.target.id !== 'tm-draw-file' || !editB) return;
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (!DRAW_OK.test(f.name)) { toast('Use a PDF, PNG, JPG or DXF file. A DWG file must be saved as DXF first.'); return; }
    if (f.size > DRAW_MAX) { toast('That file is over 2 MB. Reduce its size and try again.'); return; }
    if (drawings.list.length >= 10) { toast('Up to 10 drawings per building.'); return; }
    const rd = new FileReader();
    rd.onload = () => { drawings.list.push({ name: f.name, size: f.size, data: rd.result, addedAt: new Date().toISOString() }); saveDrawings(editB.id).then(() => { $('tm-draw-list').innerHTML = drawingRows(); toast('Drawing attached'); }).catch(x => { drawings.list.pop(); toast(x.message); }); };
    rd.readAsDataURL(f);
  });
  bp.addEventListener('click', e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return; const id = tr.dataset.id;
    if (e.target.closest('[data-edit-b]')) { editB = bList.find(x => x.id === id); loadDrawings(id).catch(() => { drawings = { version: 0, list: [] }; }).then(drawBuildings); return; }
    if (e.target.closest('[data-open]')) { window.MuscatERP.saveAll(true); window.ERPAuth.choose(id); }
    else if (e.target.closest('[data-rename]')) { const n = window.prompt('New name', bName(id)); if (n) call('/api/buildings', { id, name: n }).then(reloadList).catch(x => toast(x.message)); }
    else if (e.target.closest('[data-archive]')) { const a = e.target.closest('[data-archive]').dataset.archive === 'true'; if (window.confirm((a ? 'Archive ' : 'Restore ') + bName(id) + '?')) call('/api/buildings', { id, archived: a }).then(() => (a && id === window.ERPBuilding ? window.ERPAuth.choose('b1') : reloadList())).catch(x => toast(x.message)); }
  });

  // ---------- users ----------
  let editUser = null;
  function drawUsers() {
    call('/api/users').then(r => {
      users = r.users; const u = editUser || { role: 'Site Engineer', buildings: [window.ERPBuilding], active: true };
      const access = x => x.buildings === '*' ? 'All buildings' : x.buildings.map(bName).join(', ');
      $('tm-users').innerHTML = '<h2 class="card-heading">Users</h2><p class="card-sub">Each person gets their own sign-in, role and buildings.</p><div class="table-wrap"><table class="dm-table"><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Buildings</th><th>State</th><th></th></tr></thead><tbody>' + users.map(x => '<tr data-id="' + x.id + '"><td>' + esc(x.name) + '</td><td>' + esc(x.username) + '</td><td>' + esc(roleLabel(x.role)) + '</td><td>' + esc(access(x)) + '</td><td>' + (x.active ? 'Active' : 'Disabled') + '</td><td><button type="button" class="vp-btn" data-edit>Edit</button></td></tr>').join('') + '</tbody></table></div>' +
        '<h3 class="card-heading" style="margin-top:14px">' + (u.id ? 'Edit ' + esc(u.username) : 'Add a user') + '</h3><form class="dm-form tm-box">' + field('Full name *', input('name', u.name || '', 'text', 'required')) + (u.id ? '' : field('Username *', input('username', '', 'text', 'required autocomplete="off"'))) + field(u.id ? 'New password (leave empty to keep)' : 'Password * (8+)', input('password', '', 'password', 'autocomplete="new-password"' + (u.id ? '' : ' required'))) + field('Role', '<select name="role">' + opts(ROLES.map(r => [r, roleLabel(r)]), u.role) + '</select>') +
        '<div class="tm-field"><span>Buildings</span>' + bsel(u.buildings) + '</div>' +
        '<div class="tm-field"><span>Tabs this person can open</span>' + msel('tabs', TAB_ITEMS(), u.tabs || '*', { all: 'All tabs', none: 'Command Centre only' }) + '</div>' +
        '<div class="tm-field"><span>What this person can do</span>' + msel('features', FEATURES, u.features || '*', { all: 'Everything their role allows', none: 'View only' }) + '</div>' + (u.id ? field('State', '<select name="active">' + opts([['true', 'Active'], ['false', 'Disabled']], String(u.active)) + '</select>') : '') + '<div class="dm-bar"><button class="btn btn-primary">' + (u.id ? 'Save user' : 'Add user') + '</button>' + (u.id ? '<button type="button" class="btn" data-cancel-edit>Cancel</button>' : '') + '</div></form>';
      up.querySelectorAll('.tm-bsel').forEach(syncBsel);
    }).catch(e => failCard('tm-users', 'Users', e, drawUsers));
  }
  // Buildings dropdown: tick "All buildings" or any number of buildings (same saved values as before: '*' or a list of ids)
  const TAB_ITEMS = () => [...document.querySelectorAll('.nav-tab')].filter(b => !['dashboard', 'users', 'buildings'].includes(b.dataset.tab)).map(b => [b.dataset.tab, b.getAttribute('aria-label') || b.dataset.tab]);
  const FEATURES = [['floors.work', 'Update floors and progress'], ['floors.approve', 'Approve floors'], ['accounts.work', 'Enter accounts'], ['accounts.approve', 'Approve vouchers'], ['procurement.work', 'Procurement entries'], ['compliance.work', 'Site and safety entries'], ['compliance.approve', 'Approve safety'], ['datasheet.work', 'Edit data sheet'], ['setup.work', 'Change setup']];
  const bsel = sel => msel('buildings', window.ERPBuildings.filter(b => !b.archived).map(b => [b.id, b.name]), sel, { all: 'All buildings', none: 'Choose buildings' });
  function msel(name, items, sel, o) {
    const all = !!o.all && sel === '*';
    return '<details class="tm-bsel"><summary></summary><div class="tm-bsel-list">' + (o.all ? '<label><input type="checkbox" value="*"' + (all ? ' checked' : '') + '> ' + esc(o.all) + '</label>' : '') +
      items.map(i => '<label><input type="checkbox" value="' + esc(i[0]) + '"' + (!all && Array.isArray(sel) && sel.includes(i[0]) ? ' checked' : '') + '> ' + esc(i[1]) + '</label>').join('') +
      '</div><input type="hidden" name="' + name + '" data-multi="1" data-all="' + esc(o.all || '') + '" data-none="' + esc(o.none) + '"></details>';
  }
  function syncBsel(d) {
    const boxes = [...d.querySelectorAll('input[type=checkbox]')], on = boxes.filter(b => b.checked);
    const hidden = d.querySelector('input[type=hidden]'), s = d.querySelector('summary');
    const all = on.some(b => b.value === '*');
    hidden.value = on.map(b => b.value).join(',');
    s.textContent = all ? hidden.dataset.all : on.length === 0 ? hidden.dataset.none : on.map(b => b.parentElement.textContent.trim()).join(', ');
  }
  const up = $('tm-users');
  const mselChange = e => {
    const d = e.target.closest && e.target.closest('.tm-bsel'); if (!d || e.target.type !== 'checkbox') return;
    if (e.target.checked) d.querySelectorAll('input[type=checkbox]').forEach(b => { if ((e.target.value === '*') !== (b.value === '*') && b !== e.target) b.checked = false; });
    syncBsel(d);
  };
  up.addEventListener('change', mselChange); $('tm-tasks').addEventListener('change', mselChange);
  up.addEventListener('submit', e => { e.preventDefault(); const v = values(e.target); if (v.buildings.includes('*')) v.buildings = '*'; if (v.tabs.includes('*')) v.tabs = '*'; if (v.features.includes('*')) v.features = '*'; if (editUser) { v.id = editUser.id; v.active = v.active === 'true'; if (!v.password) delete v.password; } call('/api/users', v).then(() => { editUser = null; toast('User saved'); drawUsers(); }).catch(x => toast(x.message)); });
  up.addEventListener('click', e => { if (e.target.closest('[data-cancel-edit]')) { editUser = null; drawUsers(); } else if (e.target.closest('[data-edit]')) { editUser = users.find(u => u.id === e.target.closest('tr').dataset.id); drawUsers(); } });

  tabs[0].addEventListener('click', () => { editing = null; refreshTasks(); });
  tabs[1].addEventListener('click', drawBuildings);
  tabs[2].addEventListener('click', () => { editUser = null; drawUsers(); });
  loadTasks().catch(() => {});

  // ---------- notice other people's changes ----------
  let warned = false;
  setInterval(() => {
    loadTasks().catch(() => {});
    if (window.ErpStore.pending()) return;
    call('/api/versions').then(r => {
      const mine = k => /^sys_/.test(k) || /(^|__)erp_(workforce_assets|material_requisitions)$/.test(k); // B 4.5.22: lists that reload themselves (tasks, requisitions, workforce) are not an 'update by another user'
      const changed = Object.keys(r.versions).some(k => { const m = /^(b\d+)__/.exec(k); return !mine(k) && window.ErpStore.version(k) > 0 && (k === 'erp_company' || (m ? m[1] : 'b1') === window.ERPBuilding) && !window.ErpStore.pending() && window.ErpStore.version(k) < r.versions[k]; });
      if (changed && !warned) { warned = true; const b = document.createElement('button'); b.id = 'tm-updated'; b.className = 'btn btn-primary'; b.textContent = 'Updated by another user - Reload'; b.onclick = () => location.reload(); document.body.appendChild(b); }
    }).catch(e => { if (/sign in/i.test(e.message)) location.reload(); });
  }, 15000);
})();
