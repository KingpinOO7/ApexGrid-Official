'use strict';
/* Logins, permissions, buildings and task assignment. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROLES = ['Owner', 'Site Engineer', 'QA/QC', 'Storekeeper', 'Viewer', 'Foreman'];
const ASSIGNERS = ['Owner', 'Site Engineer'];
const PRIORITY = ['Low', 'Normal', 'High', 'Urgent'];
const TASK_STATUS = ['Open', 'In Progress', 'Done', 'Cancelled'];
const SESSION_MS = 12 * 3600 * 1000;
const S1 = ['Steel Work Column', 'Column & Concrete Work', 'Block Work', 'Steel Work Slab', 'Concrete Slab'];
const S2 = ['Electric Wall Work', 'Bathroom Wall Piping', 'Plaster', 'Bathroom & Kitchen Wall Tile', 'Bathroom Waterproof', 'Kitchen Floor Piping', 'Floor Electrical Piping', 'Floor Tiles', 'Paint', 'Electrical Fitting', 'Sanitary Ware', 'Main Electrical Connection', 'Main Water Connection'];

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const text = (v, max = 120) => String(v == null ? '' : v).trim().slice(0, max);
const int = (v, min, max, label) => { const n = Number(v); if (!Number.isInteger(n) || n < min || n > max) throw fail(`${label} must be a whole number from ${min} to ${max}`); return n; };
const isDate = d => d === '' || (/^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d);

/* blank data for a new building */
// custom unit names: { 'GROUND FLOOR': ['Shop A'], 'FLOOR 1': ['Flat 101', ...], PENTHOUSE: [...] } - plain text, at most 60 per floor
function cleanUnitNames(v) {
  const out = {};
  if (!v || typeof v !== 'object') return out;
  for (const k of Object.keys(v)) {
    if (!/^(GROUND FLOOR|PENTHOUSE|FLOOR \d{1,2})$/.test(k)) continue;
    const arr = (Array.isArray(v[k]) ? v[k] : String(v[k]).split(',')).map(s => text(s, 40)).filter(Boolean);
    if (arr.length > 60 || new Set(arr.map(s => s.toLowerCase())).size !== arr.length) throw fail('Unit names on one floor must be different and at most 60: ' + k);
    if (arr.length) out[k] = arr;
  }
  return out;
}
function blankBuilding(o) {
  const floors = int(o.floors, 0, 60, 'Floors above ground'), per = int(o.flatsPerFloor, 0, 40, 'Flats per floor'), shops = int(o.shops, 0, 100, 'Ground floor shops');
  const budget = Number(o.budget || 0); if (!isFinite(budget) || budget < 0) throw fail('Budget must be 0 or more');
  const ph = int(o.penthouse || 0, 0, 20, 'Penthouse units'), names = cleanUnitNames(o.unitNames);
  const shopNames = names['GROUND FLOOR'] || [], shopCount = shopNames.length || shops;
  const list = [{ key: 'GROUND FLOOR', title: `GROUND FLOOR - ${shopCount} SHOPS`, shortLabel: 'GF' }];
  for (let f = 1; f <= floors; f++) list.push({ key: `FLOOR ${f}`, title: `FLOOR ${f} - ${(names[`FLOOR ${f}`] || []).length || per} FLATS`, shortLabel: `F${f}` });
  if (ph) list.push({ key: 'PENTHOUSE', title: `PENTHOUSE - ${(names.PENTHOUSE || []).length || ph} UNITS`, shortLabel: 'PH' });
  const stage = names => list.map(f => Object.assign({ overall: 0, tasks: names.map(work => ({ work, status: 'Not Started', progress: 0 })) }, f));
  const flatTracker = [], flatReport = [];
  const addUnits = (floor, flats) => flats.forEach(flat => {
    const values = {};
    S2.forEach(work => { values[work] = 0; flatTracker.push({ floor, flat, stage: 'Stage 2 - Finishing', work, status: 'Not Started', progress: 0, team: '', startDate: '', finishDate: '', remarks: '' }); });
    flatReport.push({ floor, flat, values, overall: 0 });
  });
  for (let f = 1; f <= floors; f++) addUnits(`Floor ${f}`, names[`FLOOR ${f}`] || Array.from({ length: per }, (_, i) => `Flat ${f}${String(i + 1).padStart(2, '0')}`));
  if (ph) addUnits('Penthouse', names.PENTHOUSE || Array.from({ length: ph }, (_, i) => `PH${String(i + 1).padStart(2, '0')}`));
  return {
    schemaVersion: 2, savedAt: new Date().toISOString(), selectedFloorKey: 'GROUND FLOOR',
    projectData: {
      sourceLabel: 'New building', projectDetails: { projectName: o.name, plotNo: text(o.plotNo), location: text(o.location), ownerClient: text(o.client), siteManager: '', consultant: '', projectStartDate: '', targetCompletion: '', daysElapsed: 0, daysRemaining: 0 },
      unitNames: names, milestones: [], stage1Floors: stage(S1), stage2Floors: stage(S2), flatTracker, flatReport, materials: [], engineerVisits: [], rawSheets: {}
    },
    erpExtras: { budgetOMR: budget, coords: '', siteInCharge: '', signOffs: [], compliance: [], workforce: [], requisition: { mrNo: 'MR-001', item: '', qty: '', floor: '', letterheadImg: '' }, gallery: [] }
  };
}

function createTeam({ dataDir, readKey, writeKey, audit = () => {} }) {
  const authDir = path.join(dataDir, 'auth');
  const usersFile = path.join(authDir, 'users.json');
  const sessions = new Map(), failures = new Map();

  const readUsers = () => { try { return JSON.parse(fs.readFileSync(usersFile, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return []; throw fail('The user file is damaged. Restore data/auth/users.json from your copy.', 500); } };
  const writeUsers = list => { fs.mkdirSync(authDir, { recursive: true }); fs.writeFileSync(usersFile + '.tmp', JSON.stringify(list, null, 1), { mode: 0o600 }); fs.renameSync(usersFile + '.tmp', usersFile); };
  const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
  const checkPassword = pw => { if (typeof pw !== 'string' || pw.length < 8 || pw.length > 200) throw fail('Password needs at least 8 characters'); };
  const withPassword = (u, pw) => { checkPassword(pw); u.salt = crypto.randomBytes(16).toString('hex'); u.hash = hash(pw, u.salt); return u; };
  const publicUser = u => ({ id: u.id, username: u.username, name: u.name, role: u.role, buildings: u.buildings, active: u.active, tabs: u.tabs || '*', features: u.features || '*', twoStep: !!u.totp });

  // ---------- buildings and tasks live in the data store so backups include them ----------
  const sysRead = (key, fallback) => { const r = readKey(key); return r ? r.value : fallback; };
  const sysWrite = (key, value) => writeKey(key, value);
  const mainName = () => { try { return JSON.parse(readKey('muscat_erp_state_v1').value).projectData.projectDetails.projectName; } catch (e) { return ''; } };
  // the first building takes its project name until someone renames it
  // B 4.6.0: a fresh install has NO building. The first one is only a hidden placeholder until a project name, floors or an Excel file arrive (or someone adds a building).
  const firstHasData = () => { try { const d = JSON.parse(readKey('muscat_erp_state_v1').value).projectData; return !!((d.projectDetails || {}).projectName || (d.stage1Floors || []).length || (d.stage2Floors || []).length); } catch (e) { return false; } };
  const buildings = () => (sysRead('sys_buildings', null) || [{ id: 'b1', type: 'Mixed', archived: false }]).map(b => b.id === 'b1' && !b.renamed ? Object.assign({}, b, firstHasData() ? { name: mainName() || 'Building 1' } : { name: 'No building yet', placeholder: true }) : b);
  const stored = list => list.map(b => { const c = Object.assign({}, b); delete c.placeholder; return c; });
  const tasks = () => sysRead('sys_tasks', []);
  const canSee = (u, id) => u.buildings === '*' || u.buildings.includes(id);
  const isAdmin = u => u.role === 'Owner' && u.buildings === '*';

  const keyBuilding = key => { const m = /^(b\d+)__/.exec(key); return m ? m[1] : 'b1'; };
  function canRead(u, key) { if (key.startsWith('sys_')) return false; return key === 'erp_company' || (key === 'erp_workforce_assets' && u.role !== 'Foreman') || (u.role !== 'Foreman' && canSee(u, keyBuilding(key))); }
  function canWrite(u, key) {
    if (!canRead(u, key) || u.role === 'Viewer' || u.role === 'Foreman') return false;
    if (Array.isArray(u.features) && !u.features.some(f => /\.(work|approve)$/.test(f))) return false;
    if (key === 'erp_company') return isAdmin(u);
    if (/muscat_erp_ledger/.test(key)) return u.role === 'Owner';
    return true;
  }

  // Edit building: plot, location, client, budget, penthouse and unit names. Progress already entered is kept (matched by unit name).
  function editDetails(x, d) {
    const key = (x.id === 'b1' ? '' : x.id + '__') + 'muscat_erp_state_v1', rec = readKey(key);
    if (!rec) throw fail('Open this building once and save it before editing its details');
    const state = JSON.parse(rec.value), pd = state.projectData;
    if (d.plotNo !== undefined) pd.projectDetails.plotNo = text(d.plotNo);
    if (d.location !== undefined) pd.projectDetails.location = text(d.location);
    if (d.client !== undefined) pd.projectDetails.ownerClient = text(d.client);
    if (d.budget !== undefined) { const n = Number(d.budget); if (!isFinite(n) || n < 0) throw fail('Budget must be 0 or more'); state.erpExtras = state.erpExtras || {}; state.erpExtras.budgetOMR = n; }
    const names = cleanUnitNames(d.unitNames), ph = d.penthouse === undefined ? undefined : int(d.penthouse || 0, 0, 20, 'Penthouse units');
    if (ph !== undefined && ph > 0 && !(names.PENTHOUSE || []).length && !(pd.unitNames || {}).PENTHOUSE) names.PENTHOUSE = Array.from({ length: ph }, (_, i) => `PH${String(i + 1).padStart(2, '0')}`);
    const label = k => k === 'PENTHOUSE' ? 'Penthouse' : k === 'GROUND FLOOR' ? null : 'Floor ' + k.split(' ')[1];
    for (const k of Object.keys(names)) {
      pd.unitNames = Object.assign(pd.unitNames || {}, { [k]: names[k] });
      const word = k === 'GROUND FLOOR' ? 'SHOPS' : k === 'PENTHOUSE' ? 'UNITS' : 'FLATS';
      for (const stg of ['stage1Floors', 'stage2Floors']) {
        let f = pd[stg].find(i => i.key === k);
        if (!f && k === 'PENTHOUSE') { const tpl = pd[stg][pd[stg].length - 1]; f = JSON.parse(JSON.stringify(tpl)); f.key = 'PENTHOUSE'; f.shortLabel = 'PH'; f.overall = 0; f.tasks.forEach(tk => { tk.status = 'Not Started'; tk.progress = 0; }); pd[stg].push(f); }
        if (f) f.title = `${k} - ${names[k].length} ${word}`;
      }
      const fl = label(k); if (!fl) continue;
      const old = pd.flatReport.filter(r => r.floor === fl), keep = pd.flatTracker.filter(r => r.floor === fl);
      pd.flatReport = pd.flatReport.filter(r => r.floor !== fl); pd.flatTracker = pd.flatTracker.filter(r => r.floor !== fl);
      names[k].forEach((flat, i) => {
        const r = old.find(o2 => o2.flat === flat) || old[i];
        if (r) {
          const prev = r.flat; pd.flatReport.push(Object.assign({}, r, { flat }));
          keep.filter(tr => tr.flat === prev).forEach(tr => pd.flatTracker.push(Object.assign({}, tr, { flat })));
        } else {
          const values = {}; S2.forEach(work => { values[work] = 0; pd.flatTracker.push({ floor: fl, flat, stage: 'Stage 2 - Finishing', work, status: 'Not Started', progress: 0, team: '', startDate: '', finishDate: '', remarks: '' }); });
          pd.flatReport.push({ floor: fl, flat, values, overall: 0 });
        }
      });
    }
    state.savedAt = new Date().toISOString();
    writeKey(key, JSON.stringify(state), rec.version);
  }

  const TAB_KEYS = ['dashboard', 'manager', 'floors', 'stages', 'timeline', 'accounts', 'site', 'datasheet', 'tasks', 'buildings', 'users', 'setup', 'workforce', 'assets'];
  const FEATURE_KEYS = ['floors.work', 'floors.approve', 'accounts.work', 'accounts.approve', 'procurement.work', 'compliance.work', 'compliance.approve', 'datasheet.work', 'setup.work'];
  const twostep = require('./twostep'); // B: two-step sign-in
  function cleanUser(body, existing) {
    const u = existing ? Object.assign({}, existing) : { id: 'u' + crypto.randomBytes(5).toString('hex'), active: true };
    if (!existing) { u.username = text(body.username, 40).toLowerCase(); if (!/^[a-z0-9._-]{3,40}$/.test(u.username)) throw fail('Username: 3-40 letters, numbers, dot, dash or underscore'); }
    if (body.name !== undefined || !existing) { u.name = text(body.name, 60); if (!u.name) throw fail('Full name is required'); }
    if (body.role !== undefined || !existing) { if (!ROLES.includes(body.role)) throw fail('Unknown role'); u.role = body.role; }
    if (body.buildings !== undefined || !existing) {
      const ids = new Set(buildings().map(b => b.id));
      if (body.buildings !== '*' && !(Array.isArray(body.buildings) && body.buildings.length && body.buildings.every(i => ids.has(i)))) throw fail('Choose at least one building');
      u.buildings = body.buildings;
    }
    if (body.tabs !== undefined) {
      if (body.tabs === '*') delete u.tabs;
      else if (Array.isArray(body.tabs) && body.tabs.every(k => TAB_KEYS.includes(k))) u.tabs = body.tabs; else throw fail('Unknown tab in the list');
    }
    if (body.features !== undefined) {
      if (body.features === '*') delete u.features;
      else if (Array.isArray(body.features) && body.features.every(k => FEATURE_KEYS.includes(k))) u.features = body.features; else throw fail('Unknown feature in the list');
    }
    if (body.active !== undefined) u.active = body.active === true;
    if (!existing || body.password) withPassword(u, body.password);
    if (existing && body.password) { delete u.totp; delete u.totpNew; delete u.totpLast; } // B: Admin reset also covers a lost phone
    return u;
  }

  // ---------- sessions ----------
  const cookie = (token, age) => `erp_sid=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}`;
  function currentUser(req) {
    const token = (/(?:^|;\s*)erp_sid=([a-f0-9]{64})/.exec(req.headers.cookie || '') || [])[1];
    const s = token && sessions.get(token);
    if (!s || s.until < Date.now()) return null;
    const u = readUsers().find(x => x.id === s.id && x.active);
    return u ? Object.assign({ token }, u) : null;
  }
  function startSession(u) { const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, { id: u.id, until: Date.now() + SESSION_MS }); return cookie(token, SESSION_MS / 1000); }
  const endSessions = (id, keep) => { for (const [t, s] of sessions) if (s.id === id && t !== keep) sessions.delete(t); };
  const loopback = req => /^(::1|::ffff:127\.|127\.)/.test(req.socket.remoteAddress || '') && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '');

  const field = require('./field')({ readKey, writeKey, buildings, canSee, isAdmin, findActiveUser: id => readUsers().find(u => u.id === id && u.active) || null, approverUsers: building => readUsers().filter(u => u.active && canSee(u, building)).map(publicUser), audit });

  /* handles /api/... team routes; returns true when it has answered */
  async function route(req, res, p, { send, readBody }) {
    const method = req.method;
    const body = async () => { if (!/^application\/json/.test(req.headers['content-type'] || '')) throw fail('JSON only', 415); const b = await readBody(req); if (!b || typeof b !== 'object') throw fail('Bad request'); return b; };
    const ok = (data, headers) => { send(res, 200, data, headers); return true; };
    const me = currentUser(req);
    if (p === '/api/me' && method === 'GET') {
      if (!readUsers().length) return ok({ auth: true, setup: true, local: loopback(req) });
      if (!me) return ok({ auth: true, user: null });
      return ok({ auth: true, user: publicUser(me), buildings: buildings().filter(b => canSee(me, b.id)) });
    }
    if (p === '/api/setup' && method === 'POST') {
      const b = await body();
      if (readUsers().length) throw fail('Setup is already done', 403);
      if (!loopback(req)) throw fail('Create the first Admin account on the server computer itself (http://localhost).', 403);
      const u = cleanUser(Object.assign({}, b, { role: 'Owner', buildings: '*' })); writeUsers([u]); audit(u, 'sign in', 'first Admin account created');
      return ok({ user: publicUser(u) }, { 'Set-Cookie': startSession(u) });
    }
    if (p === '/api/login' && method === 'POST') {
      const b = await body(); const name = text(b.username, 40).toLowerCase();
      const f = failures.get(name) || { n: 0, until: 0 };
      if (f.until > Date.now()) throw fail('Too many wrong attempts. Wait one minute.', 429);
      const u = readUsers().find(x => x.username === name);
      const given = hash(String(b.password || ''), u ? u.salt : 'none');
      if (!u || !u.active || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(u.hash))) {
        audit({ username: name }, 'sign in failed', ''); f.n++; if (f.n >= 5) { f.until = Date.now() + 60000; f.n = 0; } failures.set(name, f);
        throw fail('Wrong username or password', 401);
      }
      if (u.totp) { // B: second step, only after the password is right
        const step = twostep.check(u.totp, b.code, u.totpLast);
        if (!step) {
          if (b.code) { f.n++; if (f.n >= 5) { f.until = Date.now() + 60000; f.n = 0; } failures.set(name, f); audit(u, 'sign in failed', 'wrong two-step code'); }
          throw fail('Enter the 6-digit code from your authenticator app', 401);
        }
        writeUsers(readUsers().map(x => x.id === u.id ? Object.assign(x, { totpLast: step }) : x));
      }
      failures.delete(name); audit(u, 'sign in', '');
      return ok({ user: publicUser(u) }, { 'Set-Cookie': startSession(u) });
    }
    // B: forgot password - no e-mail/SMS here, so the request goes to the Admin, who sets a temporary password in the Users tab
    if (p === '/api/forgot' && method === 'POST') {
      const b = await body(), name = text(b.username, 40).toLowerCase(), fk = 'forgot:' + name, f = failures.get(fk) || { n: 0, until: 0 };
      if (f.until > Date.now()) throw fail('Too many requests. Try again in 10 minutes.', 429);
      f.n++; if (f.n >= 3) { f.until = Date.now() + 600000; f.n = 0; } failures.set(fk, f);
      const u = readUsers().find(x => x.username === name && x.active);
      if (u) { const list = sysRead('sys_reset_requests', []).filter(r => r.username !== name); list.push({ username: name, name: u.name, at: new Date().toISOString(), note: text(b.note, 200) }); sysWrite('sys_reset_requests', list.slice(-50)); audit(u, 'password reset requested', text(b.note, 200)); }
      return ok({ message: 'If this username exists, the Admin has been told. The Admin will give you a temporary password. Then sign in and change it.' });   // same answer whether or not the user exists
    }
    if (p === '/api/health') return false;
    if (!me) throw fail('Please sign in', 401);

    if (p === '/api/logout' && method === 'POST') { audit(me, 'sign out', ''); sessions.delete(me.token); return ok({}, { 'Set-Cookie': cookie('x', 0) }); }
    if (p.startsWith('/api/2fa/') && method === 'POST') { // B
      const b = await body(), list = readUsers(), u = list.find(x => x.id === me.id);
      if (p === '/api/2fa/start') { if (u.totp) throw fail('Already on'); u.totpNew = twostep.newSecret(); writeUsers(list); return ok({ secret: u.totpNew }); }
      if (p === '/api/2fa/enable') { const step = u.totpNew && twostep.check(u.totpNew, b.code); if (!step) throw fail('Wrong code. Check the phone clock.'); u.totp = u.totpNew; u.totpLast = step; delete u.totpNew; writeUsers(list); endSessions(me.id, me.token); audit(me, 'two-step on', ''); return ok({}); }
      if (p === '/api/2fa/disable') { if (hash(String(b.password || ''), u.salt) !== u.hash) throw fail('Password is wrong', 403); delete u.totp; delete u.totpNew; delete u.totpLast; writeUsers(list); audit(me, 'two-step off', ''); return ok({}); }
      throw fail('Not found', 404);
    }
    if (p === '/api/password' && method === 'POST') {
      const b = await body(); if (hash(String(b.current || ''), me.salt) !== me.hash) throw fail('Current password is wrong', 403);
      const list = readUsers(); withPassword(list.find(x => x.id === me.id), b.next); writeUsers(list); endSessions(me.id, me.token); return ok({});
    }
    if (p === '/api/reset-requests' && method === 'GET') { if (!isAdmin(me)) throw fail('Only the Admin can see reset requests', 403); return ok({ requests: sysRead('sys_reset_requests', []) }); }   // B
    if (p === '/api/users') {
      if (method === 'GET') {
        if (isAdmin(me)) return ok({ users: readUsers().map(publicUser) });
        return ok({ users: readUsers().filter(u => u.active && buildings().some(b => canSee(me, b.id) && canSee(u, b.id))).map(u => ({ id: u.id, name: u.name, role: u.role, buildings: u.buildings, active: true })) });
      }
      if (method === 'POST') {
        if (!isAdmin(me)) throw fail('Only an Admin with all buildings can manage users', 403);
        const b = await body(), list = readUsers(), old = b.id ? list.find(x => x.id === b.id) : null;
        if (b.id && !old) throw fail('User not found', 404);
        const u = cleanUser(b, old);
        if (!old && list.some(x => x.username === u.username)) throw fail('That username already exists', 409);
        const next = old ? list.map(x => x.id === u.id ? u : x) : list.concat(u);
        if (!next.some(x => x.active && isAdmin(x))) throw fail('At least one active Admin with all buildings is required');
        audit(me, old ? 'user changed' : 'user added', u.username + ' (' + u.role + ')');
        writeUsers(next); if (old && (b.password || !u.active)) endSessions(u.id, u.id === me.id ? me.token : null);
        if (old && b.password) sysWrite('sys_reset_requests', sysRead('sys_reset_requests', []).filter(r => r.username !== u.username));   // B: request done
        return ok({ user: publicUser(u) });
      }
    }
    if (p === '/api/buildings') {
      if (method === 'GET') {
        const all = tasks();
        return ok({ buildings: buildings().filter(b => !b.placeholder && canSee(me, b.id)).map(b => {
          const out = Object.assign({ openTasks: all.filter(t => t.building === b.id && (t.status === 'Open' || t.status === 'In Progress')).length }, b);
          try {
            const d = JSON.parse(readKey((b.id === 'b1' ? '' : b.id + '__') + 'muscat_erp_state_v1').value).projectData;
            const avg = l => l.length ? Math.round(l.reduce((a, f) => a + (Number(f.overall) || 0), 0) / l.length) : 0;
            Object.assign(out, { stage1: avg(d.stage1Floors), stage2: avg(d.stage2Floors), floors: d.stage1Floors.length, flats: (d.flatReport || []).length, location: d.projectDetails.location || '' });
            if (isAdmin(me)) {
              const st = JSON.parse(readKey((b.id === 'b1' ? '' : b.id + '__') + 'muscat_erp_state_v1').value);
              out.details = { plotNo: d.projectDetails.plotNo || '', client: d.projectDetails.ownerClient || '', budget: (st.erpExtras || {}).budgetOMR || 0,
                units: d.stage1Floors.map(f => ({ key: f.key, title: f.title, names: f.key === 'GROUND FLOOR' ? ((d.unitNames || {})['GROUND FLOOR'] || []) : (d.flatReport || []).filter(r => r.floor === (f.key === 'PENTHOUSE' ? 'Penthouse' : 'Floor ' + f.key.split(' ')[1])).map(r => r.flat) })) };
            }
          } catch (e) { /* not saved yet */ }
          return out;
        }) });
      }
      if (method === 'POST') {
        if (!isAdmin(me)) throw fail('Only an Admin with all buildings can manage buildings', 403);
        const b = await body(), list = buildings();
        if (b.id) {
          const x = list.find(i => i.id === b.id); if (!x) throw fail('Building not found', 404);
          if (b.name !== undefined) { x.name = text(b.name, 80); if (!x.name) throw fail('Name is required'); x.renamed = true; }
          if (b.type !== undefined && ['Residential', 'Commercial', 'Mixed'].includes(b.type)) x.type = b.type;
          if (b.details) editDetails(x, b.details);
          if (b.archived !== undefined) { if (x.id === 'b1' && b.archived) throw fail('The first building cannot be archived'); x.archived = b.archived === true; }
          audit(me, b.archived !== undefined ? (x.archived ? 'building archived' : 'building restored') : 'building edited', x.name);
          sysWrite('sys_buildings', stored(list)); return ok({ building: x });
        }
        const name = text(b.name, 80); if (!name) throw fail('Name is required');
        if (list.some(i => i.name.toLowerCase() === name.toLowerCase())) throw fail('A building with that name already exists', 409);
        if (list.length >= 200) throw fail('Building limit reached');
        const payload = blankBuilding(Object.assign({}, b, { name }));
        const reuse = list.length === 1 && list[0].placeholder === true;   // the very first building takes the reserved first slot
        const id = reuse ? 'b1' : 'b' + (Math.max(...list.map(i => Number(i.id.slice(1)))) + 1);
        const x = { id, name, type: ['Residential', 'Commercial', 'Mixed'].includes(b.type) ? b.type : 'Mixed', archived: false };
        if (reuse) x.renamed = true;
        const put = (k, v) => {
          const full = `${id === 'b1' ? '' : id + '__'}${k}`, have = reuse ? readKey(full) : null;
          if (!have) return writeKey(full, JSON.stringify(v));
          // 4.6.0: the reserved first slot may already hold records: never overwrite them, only give the project its name
          if (k === 'muscat_erp_state_v1') { try { const st = JSON.parse(have.value); st.projectData.projectDetails = st.projectData.projectDetails || {}; if (!st.projectData.projectDetails.projectName) { st.projectData.projectDetails.projectName = name; writeKey(full, JSON.stringify(st)); } } catch (e) { /* leave the saved data exactly as it is */ } }
        };
        put('muscat_erp_state_v1', payload); put('muscat_erp_ledger_v1', { entries: [], vouchers: [] }); put('erp_changelog', []); put('erp_progress_history', {});
        audit(me, 'building added', name);
        sysWrite('sys_buildings', reuse ? [x] : stored(list).concat(x)); return ok({ building: x });
      }
    }
    if (p === '/api/field' || p.startsWith('/api/field/')) return field(p, method, me, body, ok);
    if (p === '/api/tasks') {
      const manage = ASSIGNERS.includes(me.role);
      const visible = t => canSee(me, t.building) && (manage || t.assignees.includes(me.id));
      if (method === 'GET') return ok({ tasks: tasks().filter(visible), canAssign: manage });
      if (method === 'POST') {
        const b = await body(), list = tasks(), now = new Date().toISOString();
        const old = b.id ? list.find(t => t.id === b.id && visible(t)) : null;
        if (b.id && !old) throw fail('Task not found', 404);
        if (!old && !manage) throw fail('Your role cannot assign tasks', 403);
        const t = old ? Object.assign({}, old) : { id: 't' + crypto.randomBytes(6).toString('hex'), status: 'Open', createdBy: me.name, createdAt: now, notes: [] };
        const detail = ['title', 'details', 'building', 'location', 'assignees', 'priority', 'due'];
        if (detail.some(k => b[k] !== undefined) || !old) {
          if (!manage) throw fail('You can only change the status and add notes', 403);
          const v = Object.assign({ details: '', location: '', priority: 'Normal', due: '' }, old || {}, b);
          if (!text(v.title)) throw fail('Task title is required');
          if (!buildings().some(x => x.id === v.building && !x.archived) || !canSee(me, v.building)) throw fail('Choose a building');
          const users = readUsers();
          if (!Array.isArray(v.assignees) || !v.assignees.length || !v.assignees.every(i => users.some(u => u.id === i && u.active && canSee(u, v.building)))) throw fail('Choose at least one user who has access to this building');
          if (!PRIORITY.includes(v.priority)) throw fail('Unknown priority');
          if (!isDate(v.due)) throw fail('Due date is not valid');
          Object.assign(t, { title: text(v.title), details: text(v.details, 1000), building: v.building, location: text(v.location, 80), assignees: [...new Set(v.assignees)], priority: v.priority, due: v.due });
        }
        if (b.status !== undefined) { if (!TASK_STATUS.includes(b.status)) throw fail('Unknown status'); if (b.status === 'Cancelled' && !manage) throw fail('Only a manager can cancel a task', 403); if (b.status !== t.status) { t.notes = t.notes.concat({ at: now, by: me.name, text: `Status: ${t.status} → ${b.status}` }); t.status = b.status; } }
        if (text(b.note, 500)) t.notes = t.notes.concat({ at: now, by: me.name, text: text(b.note, 500) });
        t.notes = t.notes.slice(-100); t.updatedAt = now;
        if (!old && list.length >= 20000) throw fail('Task limit reached');
        sysWrite('sys_tasks', old ? list.map(x => x.id === t.id ? t : x) : list.concat(t));
        return ok({ task: t });
      }
    }
    return false;
  }

  const findActiveUser = id => readUsers().find(u => u.id === id && u.active) || null;
  const approverUsers = building => readUsers().filter(u => u.active && u.id && canSee(u, building)).map(publicUser);
  return { route, currentUser, canRead, canWrite, isAdmin, buildings, findActiveUser, approverUsers };
}

module.exports = { createTeam, blankBuilding, ROLES };
