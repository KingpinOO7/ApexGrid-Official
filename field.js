'use strict';
/* Field work: foremen send, supervisors approve. Nothing reaches the dashboard before approval. */
const crypto = require('crypto');
const fail = (m, status = 400) => Object.assign(new Error(m), { status });
const text = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

module.exports = function createField({ readKey, writeKey, buildings, canSee, isAdmin, findActiveUser, approverUsers, audit }) {
  const list = () => (readKey('sys_field') || {}).value || [];
  const save = l => writeKey('sys_field', l);
  const approver = u => u.role !== 'Viewer' && u.role !== 'Foreman' &&
    (Array.isArray(u.features) ? u.features.includes('floors.approve') : ['Owner', 'Site Engineer', 'QA/QC'].includes(u.role));
  // Material requests may be decided only by the global Owner/Admin or the explicitly assigned approver.
  const ownerAdmin = typeof isAdmin === 'function' ? isAdmin : (u => !!(u && u.role === 'Owner' && u.buildings === '*'));
  const materialApprover = (u, x) => {
    if (ownerAdmin(u)) return true;
    if (!x || x.approverId !== u.id || typeof findActiveUser !== 'function') return false;
    const active = findActiveUser(u.id);
    return !!active && (active.buildings === '*' || active.buildings.includes(x.building));
  };
  const stateKey = id => (id === 'b1' ? '' : id + '__') + 'muscat_erp_state_v1';
  const mine = u => buildings().filter(b => !b.archived && canSee(u, b.id));
  function floors(id) {
    const r = readKey(stateKey(id)); if (!r) return [];
    const pd = JSON.parse(r.value).projectData, out = [];
    for (const stage of ['stage1Floors', 'stage2Floors']) for (const f of pd[stage] || [])
      out.push({ stage, key: f.key, title: f.title, works: f.tasks.map(t => ({ work: t.work, progress: t.progress })) });
    return out;
  }
  function media(v, kind, max) {
    if (!v) return '';
    if (typeof v !== 'string' || v.length > max || !new RegExp('^data:' + kind + '/[\\w.+-]+(;codecs=[\\w.]+)?;base64,[A-Za-z0-9+/=]+$').test(v)) throw fail('That ' + kind + ' file is too large or not supported');
    return v;
  }
  function apply(x, actor) {   // write an approved item into the building's data
    const key = stateKey(x.building), r = readKey(key);
    if (!r) throw fail('Open this building once in the office app first');
    const state = JSON.parse(r.value), pd = state.projectData;
    if (x.type === 'progress') {
      const f = (pd[x.stage] || []).find(i => i.key === x.floor), t = f && f.tasks.find(i => i.work === x.work);
      if (!t) throw fail('That floor or work no longer exists');
      t.progress = x.percent; t.status = x.percent >= 100 ? 'Completed' : x.percent <= 0 ? 'Not Started' : 'In-Progress';
      f.overall = Math.round(f.tasks.reduce((a, i) => a + (Number(i.progress) || 0), 0) / f.tasks.length);
    } else if (x.type === 'material') {
      pd.materials = Array.isArray(pd.materials) ? pd.materials : [];
      if (!pd.materials.some(m => m.requestId === x.id)) pd.materials.push({ no: pd.materials.length + 1, requestId: x.id, floor: x.floorTitle, floorCode: x.floor, stage: x.stage, flat: '', workCategory: 'Field request', itemMaterial: x.item, unit: x.unit,
        qtyRequired: x.qty, qtyReceived: 0, balance: x.qty, status: 'Pending', supplier: '', expectedDate: '', remarks: 'Requested by ' + x.by });
    } else return;
    state.savedAt = new Date().toISOString();
    writeKey(key, JSON.stringify(state), r.version);
    if (x.type === 'material') {
      const invKey = (x.building === 'b1' ? '' : x.building + '__') + 'erp_material_requisitions', current = readKey(invKey); let inventory = current && current.value;
      if (typeof inventory === 'string') { try { inventory = JSON.parse(inventory); } catch (e) { inventory = null; } }
      inventory = inventory && typeof inventory === 'object' ? inventory : { requests: [] };
      inventory.requests = Array.isArray(inventory.requests) ? inventory.requests : [];
      if (!inventory.requests.some(rq => rq.id === x.id)) inventory.requests.push({ id: x.id, source: 'field', items: [{ name: x.item, unit: x.unit || '', qty: x.qty }], floor: x.floorTitle, stage: x.stage, building: x.building, notes: x.note || '', status: 'Approved', createdAt: x.at, createdBy: x.by, approverId: x.approverId || '', approverName: x.approverName || '', decidedAt: new Date().toISOString(), decidedBy: actor.name, decidedById: actor.id });
      writeKey(invKey, JSON.stringify(inventory), current ? current.version : 0);
    }
  }
  return async function route(p, method, me, body, ok) {
    if (p === '/api/field' && method === 'GET') {
      const can = approver(me);
      return ok({ canApprove: can, canAssign: ownerAdmin(me), approverUsers: ownerAdmin(me) ? buildings().filter(b => !b.archived && canSee(me,b.id)).flatMap(b => approverUsers(b.id).filter(u => u.id !== me.id)) : [], user: { name: me.name, role: me.role }, buildings: mine(me).map(b => ({ id: b.id, name: b.name, floors: floors(b.id) })),
        items: list().filter(x => canSee(me, x.building) && (x.type === 'material' ? (materialApprover(me, x) || x.userId === me.id) : (can || x.userId === me.id))).slice(-100).reverse().map(x => Object.assign({}, x, { buildingName: (buildings().find(b => b.id === x.building) || {}).name || x.building, canApprove: x.type === 'material' ? materialApprover(me, x) : can, approverOptions: ownerAdmin(me) && x.type === 'material' ? approverUsers(x.building).filter(u => u.id !== me.id) : [] })) });
    }
    if (p === '/api/field' && method === 'POST') {
      if (me.role === 'Viewer') throw fail('Your account does not allow this', 403);
      const b = await body(), l = list(), cid = text(b.cid, 40);
      const dup = cid && l.find(x => x.cid === cid && x.userId === me.id); if (dup) return ok({ item: dup });
      if (!['progress', 'material', 'problem'].includes(b.type)) throw fail('Unknown type');
      if (!mine(me).some(x => x.id === b.building)) throw fail('Choose a building', 403);
      const f = floors(b.building).find(i => i.key === b.floor && ((b.type === 'progress' || b.type === 'material') ? i.stage === b.stage : true)); if (!f) throw fail('Choose a floor');
      const x = { id: 'f' + crypto.randomBytes(8).toString('hex'), cid, type: b.type, building: b.building, floor: f.key, floorTitle: f.title, stage: f.stage,
        note: text(b.note, 500), userId: me.id, by: me.name, at: new Date().toISOString(), status: 'Pending' };
      if (b.type === 'progress') {
        const w = f.works.find(i => i.work === b.work); if (!w) throw fail('Choose the work');
        const n = Number(b.percent); if (b.percent === '' || !Number.isFinite(n) || n < 0 || n > 100) throw fail('Set a percent from 0 to 100');
        Object.assign(x, { work: w.work, was: w.progress, percent: Math.round(n) });
      }
      if (b.type === 'material') { const q = Number(b.qty); if (!text(b.item, 120) || !(q > 0)) throw fail('Enter the item and quantity'); Object.assign(x, { item: text(b.item, 120), qty: q, unit: text(b.unit, 20) }); }
      const photo = media(b.photo, 'image', 1200000), voice = media(b.voice, 'audio', 2500000);
      if (b.type === 'problem' && !x.note && !photo && !voice) throw fail('Add a note, photo or voice note');
      Object.assign(x, { hasPhoto: !!photo, hasVoice: !!voice });
      if (photo || voice) writeKey('sys_field_media_' + x.id, { photo, voice });
      save(l.concat(x)); audit(me, 'field ' + x.type, f.title); return ok({ item: x });
    }
    if (p === '/api/field/assign' && method === 'POST') {
      if (!ownerAdmin(me)) throw fail('Only Owner/Admin can assign an approver', 403);
      const b = await body(), l = list(), x = l.find(i => i.id === b.id);
      if (!x || x.type !== 'material' || !canSee(me, x.building)) throw fail('Material request not found', 404);
      if (x.status !== 'Pending') throw fail('Only pending requests can be assigned', 409);
      const target = findActiveUser(String(b.approverId || ''));
      if (!target || (target.buildings !== '*' && !target.buildings.includes(x.building))) throw fail('Choose an active user assigned to this building', 400);
      Object.assign(x, { approverId: target.id, approverName: target.name, assignedBy: me.name, assignedAt: new Date().toISOString() });
      save(l); audit(me, 'assign field material approver', x.id + ' → ' + target.name);
      return ok({ item: x });
    }
    if (p === '/api/field/decide' && method === 'POST') {
      const b = await body(), l = list(), x = l.find(i => i.id === b.id);
      if (!x || !canSee(me, x.building)) throw fail('Not found', 404);
      if (x.type === 'material') {
        if (!materialApprover(me, x)) throw fail('Only Owner/Admin or the assigned approver can decide this material request', 403);
      } else if (!approver(me)) throw fail('Only a supervisor can approve progress updates', 403);
      if (x.status !== 'Pending') throw fail('Already ' + x.status.toLowerCase(), 409);
      if (b.approve === true) apply(x, me);
      Object.assign(x, { status: b.approve === true ? 'Approved' : 'Rejected', decidedBy: me.name, decidedAt: new Date().toISOString(), reason: text(b.reason, 200) });
      save(l); audit(me, 'field ' + x.status.toLowerCase(), x.floorTitle); return ok({ item: x });
    }
    if (p === '/api/field/media' && method === 'POST') {
      const b = await body(), x = list().find(i => i.id === b.id);
      if (!x || !canSee(me, x.building) || !(approver(me) || x.userId === me.id)) throw fail('Not found', 404);
      return ok((readKey('sys_field_media_' + x.id) || {}).value || {});
    }
    return false;
  };
};
