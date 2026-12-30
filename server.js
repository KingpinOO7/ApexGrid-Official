'use strict';
/*
 * Muscat ERP - local server (Stage B)
 * Zero dependencies. Node 18+.
 *  - Serves ./public and ./lib
 *  - JSON data store in ./data with atomic writes, version numbers, conflict detection
 *  - Automatic daily backups in ./backups (keeps the last 30)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const gsheet = require('./gsheet');
const { createTeam } = require('./team');
const createField = require('./field');
const openStore = require('./store');

const ROOT = __dirname;
const VERSION = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();
const MAX_BODY = 50 * 1024 * 1024; // 50 MB
const KEEP_BACKUPS = 30;
const KEEP_AUTO = 120;      // rolling backups made after saves (about the last 2 hours of changes)
const BK_RE = '(daily|manual|prerestore|auto)';
const KEY_RE = /^[a-z0-9_-]{1,64}$/;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.otf': 'font/otf', '.ttf': 'font/ttf',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.map': 'application/json',
};

function createApp(opts = {}) {
  const dataDir = opts.dataDir || path.join(ROOT, 'data');
  const backupDir = opts.backupDir || path.join(ROOT, 'backups');
  const publicDir = opts.publicDir || path.join(ROOT, 'public');
  const libDir = opts.libDir || path.join(ROOT, 'lib');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });
  const clock = opts.now || (() => new Date());
  let dirty = false;          // set by every successful save; the next scheduler tick makes an 'auto' backup

  // ---------- activity log: who did what, when (one JSON line per event; never stores passwords or record contents) ----------
  const actFile = path.join(dataDir, 'activity.jsonl'), lastSave = new Map();
  function logActivity(who, action, detail) {
    try {
      const u = who || {};
      fs.appendFileSync(actFile, JSON.stringify({ at: clock().toISOString(), user: u.username || '-', name: u.name || '', action, detail: String(detail || '').slice(0, 200) }) + '\n');
      if (fs.statSync(actFile).size > 1.5 * 1024 * 1024) { // keep the newest 4000 lines
        const lines = fs.readFileSync(actFile, 'utf8').trim().split('\n'); fs.writeFileSync(actFile, lines.slice(-4000).join('\n') + '\n');
      }
    } catch (e) { console.error('[activity]', e.message); }
  }
  function readActivity(limit) {
    try { return fs.readFileSync(actFile, 'utf8').trim().split('\n').filter(Boolean).slice(-limit).reverse().map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); } catch (e) { return []; }
  }

  // ---------- storage ----------
  const fileFor = (key) => path.join(dataDir, key + '.json');
  const db = require('./store-db')(dataDir, KEY_RE);   // null on old Node: keep using files

  const store = openStore(dataDir, KEY_RE);   // null on old Node: JSON files as before

  function readKey(key) {
    if (db) return db.read(key);
    if (store) return store.read(key);
    const f = fileFor(key);
    for (const candidate of [f, f + '.prev']) {
      try {
        const rec = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        if (rec && typeof rec.version === 'number') return rec;
      } catch (e) { /* try the previous copy */ }
    }
    return null;
  }

  function writeKey(key, value, baseVersion) {
    if (store) { const r = store.write(key, value, baseVersion); dirty = true; return r; }
    const cur = readKey(key);
    const curVersion = cur ? cur.version : 0;
    if (baseVersion !== undefined && baseVersion !== null && baseVersion !== curVersion) {
      const err = new Error('Version conflict'); err.status = 409; err.current = cur; throw err;
    }
    const rec = { key, version: curVersion + 1, updatedAt: new Date().toISOString(), value };
    if (db) { db.write(rec); dirty = true; return rec; }
    const f = fileFor(key);
    const tmp = f + '.tmp';
    const fd = fs.openSync(tmp, 'w');
    try { fs.writeSync(fd, JSON.stringify(rec)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    if (fs.existsSync(f)) fs.copyFileSync(f, f + '.prev');
    fs.renameSync(tmp, f); // atomic on the same volume
    dirty = true;
    return rec;
  }

  function requestMaterialIntegrityError(previousValue, nextValue) {
    const parse = value => { if (typeof value !== 'string') return value; try { return JSON.parse(value); } catch (e) { return null; } };
    const previous = parse(previousValue), next = parse(nextValue);
    const oldRows = previous && previous.projectData && Array.isArray(previous.projectData.materials) ? previous.projectData.materials : [];
    const newRows = next && next.projectData && Array.isArray(next.projectData.materials) ? next.projectData.materials : [];
    const oldMap = new Map(oldRows.filter(r => r && r.requestId).map(r => [r.requestId, r]));
    const newMap = new Map();
    for (const row of newRows) if (row && row.requestId) {
      if (newMap.has(row.requestId)) return 'Duplicate requisition material reference is not allowed';
      newMap.set(row.requestId, row);
    }
    const protectedFields = ['requestId','floor','floorCode','stage','itemMaterial','unit','qtyRequired','qtyReceived','balance','status'];
    for (const [id, oldRow] of oldMap) {
      const newRow = newMap.get(id);
      if (!newRow) return 'Approved requisition material rows cannot be deleted';
      for (const field of protectedFields) if (JSON.stringify(newRow[field]) !== JSON.stringify(oldRow[field])) return 'Requisition-managed material field cannot be edited: ' + field;
    }
    for (const id of newMap.keys()) if (!oldMap.has(id)) return 'Requisition material rows can only be created by an approved server-side request';
    return '';
  }

  function listKeys() {
    if (db) return db.keys().filter(k => KEY_RE.test(k));
    if (store) return store.keys();
    return fs.readdirSync(dataDir).filter(n => n.endsWith('.json')).map(n => n.slice(0, -5)).filter(k => KEY_RE.test(k)).sort();
  }

  // ---------- backups ----------
  function snapshot() {
    const out = { app: 'muscat-erp', appVersion: VERSION, createdAt: new Date().toISOString(), keys: {} };
    for (const k of listKeys()) { const r = readKey(k); if (r) out.keys[k] = r; }
    return out;
  }

  // Backup names use Muscat time (Asia/Muscat, UTC+4, no daylight saving), whatever the PC's own clock zone is.
  function muscatNow() {
    const m = new Date(clock().getTime() + 4 * 3600 * 1000), p = (n) => String(n).padStart(2, '0');
    return { date: `${m.getUTCFullYear()}-${p(m.getUTCMonth() + 1)}-${p(m.getUTCDate())}`, time: `${p(m.getUTCHours())}${p(m.getUTCMinutes())}${p(m.getUTCSeconds())}` };
  }
  function backupName(prefix) {
    const n = muscatNow();
    return `${prefix}-${n.date}` + (prefix === 'daily' ? '' : `_${n.time}`) + '.json';
  }

  function pruneBackups() {
    const files = fs.readdirSync(backupDir).filter(n => /^(daily|manual|prerestore|auto)-.*\.json$/.test(n)).sort();
    const daily = files.filter(n => n.startsWith('daily-'));
    for (const n of daily.slice(0, Math.max(0, daily.length - KEEP_BACKUPS))) fs.unlinkSync(path.join(backupDir, n));
    const auto = files.filter(n => n.startsWith('auto-'));
    for (const n of auto.slice(0, Math.max(0, auto.length - KEEP_AUTO))) fs.unlinkSync(path.join(backupDir, n));
  }

  // ---------- optional second backup folder (USB drive, OneDrive folder, other PC share) ----------
  const cfgFile = path.join(backupDir, 'backup-settings.json');
  const readCfg = () => { try { return JSON.parse(fs.readFileSync(cfgFile, 'utf8')); } catch (e) { return {}; } };
  const writeCfg = (c) => fs.writeFileSync(cfgFile, JSON.stringify(c));
  function mirror(name) {
    const c = readCfg(); if (!c.secondFolder) return;
    try {
      fs.mkdirSync(c.secondFolder, { recursive: true });
      fs.copyFileSync(path.join(backupDir, name), path.join(c.secondFolder, name));
      const keep = fs.readdirSync(c.secondFolder).filter(n => /^(daily|manual|prerestore|auto)-.*\.json$/.test(n)).sort();
      for (const n of keep.filter(x => x.startsWith('auto-')).slice(0, -KEEP_AUTO)) fs.unlinkSync(path.join(c.secondFolder, n));
      for (const n of keep.filter(x => x.startsWith('daily-')).slice(0, -KEEP_BACKUPS)) fs.unlinkSync(path.join(c.secondFolder, n));
      writeCfg(Object.assign(c, { lastCopyAt: clock().toISOString(), lastCopyError: '' }));
    } catch (e) { writeCfg(Object.assign(c, { lastCopyError: 'Could not copy to the second folder: ' + e.message })); }
  }
  function setSecondFolder(folder) {
    folder = String(folder || '').trim();
    const c = readCfg();
    if (!folder) { delete c.secondFolder; delete c.lastCopyError; writeCfg(c); return status(); }
    if (!path.isAbsolute(folder) || folder.length > 300 || folder.includes('\0')) { const e = new Error('Type the full folder path, for example D:\\ERP-Backups'); e.status = 400; throw e; }
    if (path.resolve(folder) === path.resolve(backupDir)) { const e = new Error('Choose a different folder from the main backup folder'); e.status = 400; throw e; }
    try { fs.mkdirSync(folder, { recursive: true }); const t = path.join(folder, '.erp-write-test'); fs.writeFileSync(t, 'ok'); fs.unlinkSync(t); }
    catch (er) { const e = new Error('That folder cannot be written to: ' + er.message); e.status = 400; throw e; }
    c.secondFolder = folder; c.lastCopyError = ''; writeCfg(c); return status();
  }
  function status() {
    const c = readCfg(), list = listBackups();
    return { secondFolder: c.secondFolder || '', lastCopyAt: c.lastCopyAt || '', lastCopyError: c.lastCopyError || '', lastBackupAt: list.length ? list[0].modifiedAt : '', count: list.length, keepDaily: KEEP_BACKUPS, keepRolling: KEEP_AUTO };
  }

  function makeBackup(prefix) {
    const snap = snapshot();
    const name = backupName(prefix);
    const f = path.join(backupDir, name);
    fs.writeFileSync(f + '.tmp', JSON.stringify(snap));
    fs.renameSync(f + '.tmp', f);
    pruneBackups(); mirror(name);
    return { name, keys: Object.keys(snap.keys).length };
  }

  function dailyBackupIfNeeded() {
    if (listKeys().length === 0) return null;
    const name = backupName('daily');
    // refresh today's backup at most once per hour
    const f = path.join(backupDir, name);
    try { if (Date.now() - fs.statSync(f).mtimeMs < 3600 * 1000) return null; } catch (e) { /* none yet */ }
    return makeBackup('daily');
  }

  // Called every 30 seconds by the server (and directly by tests).
  //  - at 00:00 Muscat time (the date changes) a fresh daily backup is made
  //  - at most once a minute, if anything was saved since, an 'auto' backup is made
  let lastDay = muscatNow().date, lastAuto = 0;
  function schedulerTick() {
    const done = [];
    try {
      const day = muscatNow().date;
      if (day !== lastDay) { lastDay = day; if (listKeys().length) { const r = makeBackup('daily'); dirty = false; lastAuto = clock().getTime(); done.push(r.name); logActivity({ username: 'system' }, 'daily backup', r.name); } }
      else if (dirty && clock().getTime() - lastAuto >= 60000 && listKeys().length) { dirty = false; lastAuto = clock().getTime(); const r = makeBackup('auto'); done.push(r.name); }
    } catch (e) { console.error('[backup]', e.message); }
    return done;
  }

  function listBackups() {
    return fs.readdirSync(backupDir).filter(n => /^(daily|manual|prerestore|auto)-[\w-]+\.json$/.test(n)).sort().reverse()
      .map(n => { const s = fs.statSync(path.join(backupDir, n)); return { name: n, bytes: s.size, modifiedAt: s.mtime.toISOString() }; });
  }

  function restoreBackup(name) {
    if (!/^(daily|manual|prerestore|auto)-[\w-]+\.json$/.test(name)) { const e = new Error('Bad backup name'); e.status = 400; throw e; }
    const f = path.join(backupDir, name);
    if (!fs.existsSync(f)) { const e = new Error('Backup not found'); e.status = 404; throw e; }
    let snap;
    try { snap = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { const er = new Error('Backup file is corrupt'); er.status = 422; throw er; }
    if (!snap || snap.app !== 'muscat-erp' || typeof snap.keys !== 'object') { const e = new Error('Not a Muscat ERP backup'); e.status = 422; throw e; }
    for (const k of Object.keys(snap.keys)) if (!KEY_RE.test(k) || !snap.keys[k] || typeof snap.keys[k].version !== 'number') { const e = new Error('Backup contains an invalid record: ' + k); e.status = 422; throw e; }
    makeBackup('prerestore'); // safety copy of the current state first
    for (const k of Object.keys(snap.keys)) {
      const cur = readKey(k);
      writeKey(k, snap.keys[k].value, cur ? cur.version : 0);
    }
    return { restored: Object.keys(snap.keys).length };
  }

  const fetchSheet = opts.fetchSheet || gsheet.fetchCsv;
  const team = opts.auth ? createTeam({ dataDir, readKey, writeKey, audit: logActivity }) : null;
  const field = team ? createField({ readKey, writeKey, buildings: team.buildings, canSee: (u, id) => u.buildings === '*' || u.buildings.includes(id), isAdmin: team.isAdmin, findActiveUser: team.findActiveUser, approverUsers: team.approverUsers, audit: logActivity }) : null;

  // ---------- http helpers ----------
  function send(res, status, body, headers = {}) {
    const isStr = typeof body === 'string' || Buffer.isBuffer(body);
    res.writeHead(status, Object.assign({
      'Content-Type': isStr ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'no-referrer',
    }, headers));
    res.end(isStr ? body : JSON.stringify(body));
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('Payload too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
      req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); } });
      req.on('error', reject);
    });
  }

  function serveStatic(res, baseDir, rel) {
    let p;
    try { p = decodeURIComponent(rel); } catch (e) { return send(res, 400, 'Bad request'); }
    if (p.includes('\0')) return send(res, 400, 'Bad request');
    if (p === '' || p.endsWith('/')) p += 'index.html';
    const full = path.resolve(baseDir, '.' + path.sep + p);
    if (full !== baseDir && !full.startsWith(baseDir + path.sep)) return send(res, 403, 'Forbidden');
    fs.stat(full, (err, st) => {
      if (err || !st.isFile()) return send(res, 404, 'Not found');
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
        'Content-Length': st.size, 'Cache-Control': baseDir === libDir ? 'public, max-age=86400' : 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      fs.createReadStream(full).pipe(res);
    });
  }

  // ---------- routing ----------
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname;
      if (p.startsWith('/api/')) {
        // Block cross-site writes: browser Origin must match Host when present.
        const origin = req.headers.origin;
        if (origin && req.method !== 'GET') {
          let oh; try { oh = new URL(origin).host; } catch (e) { oh = ''; }
          if (oh !== req.headers.host) return send(res, 403, { error: 'Cross-origin request blocked' });
        }
        if (p === '/api/health' && req.method === 'GET') return send(res, 200, { ok: true, app: 'muscat-erp', version: VERSION, keys: listKeys().length });
        let me = null;
        if (team) {
          if (await team.route(req, res, p, { send, readBody })) return;
          if (p !== '/api/health') {
            me = team.currentUser(req);
            if (!me) return send(res, 401, { error: 'Please sign in' });
            const dm = p.match(/^\/api\/data\/([^/]+)$/);
            if (dm && !(req.method === 'GET' ? team.canRead(me, dm[1]) : team.canWrite(me, dm[1]))) return send(res, 403, { error: 'Your account does not allow this' });
            if (p === '/api/keys' || p === '/api/versions') {
              const keys = listKeys().filter(k => team.canRead(me, k));
              if (p === '/api/keys') return send(res, 200, { keys });
              return send(res, 200, { versions: Object.fromEntries(keys.map(k => [k, (readKey(k) || {}).version])) });
            }
            if (field && (p === '/api/field' || p === '/api/field/decide' || p === '/api/field/media')) {
              const handled = await field(p, req.method, me, () => readBody(req), data => send(res, 200, data));
              if (handled !== false) return;
            }
            if ((p === '/api/gsheet' || (p === '/api/backups' && req.method === 'POST')) && (me.role === 'Viewer' || me.role === 'Foreman')) return send(res, 403, { error: 'Your account does not allow this' });
            if ((p === '/api/backup-status' || p === '/api/backup-settings' || p === '/api/activity' || p.startsWith('/api/backups/') || p.startsWith('/api/restore/') || (p === '/api/backups' && req.method === 'GET')) && !team.isAdmin(me)) return send(res, 403, { error: 'Only the Admin can open or restore backups' });
          }
        } else if (p === '/api/me') return send(res, 200, { auth: false });
        if (p === '/api/gsheet' && req.method === 'POST') {
          if (!/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'JSON only' });
          const body = await readBody(req);
          gsheet.toCsvUrl(body.link);
          return send(res, 200, { csv: await fetchSheet(body.link) });
        }
        if (p === '/api/keys' && req.method === 'GET') return send(res, 200, { keys: listKeys() });
        if (p === '/api/material-requisitions' && req.method === 'GET') {
          const building = url.searchParams.get('building') || (me.buildings === '*' ? 'b1' : me.buildings[0]);
          if (!/^b\d+$/.test(building) || (me.buildings !== '*' && !me.buildings.includes(building))) return send(res, 403, { error: 'You do not have access to this building' });
          const key = (building === 'b1' ? '' : building + '__') + 'erp_material_requisitions';
          if (!team || !team.canRead(me, key)) return send(res, 403, { error: 'Your account does not allow requisition access' });
          const saved = readKey(key); let value = saved && saved.value;
          if (typeof value === 'string') { try { value = JSON.parse(value); } catch (e) { value = null; } }
          value = value && typeof value === 'object' ? value : { requests: [] };
          return send(res, 200, { requests: Array.isArray(value.requests) ? value.requests.slice(-200).reverse().map(r => Object.assign({}, r, { canApprove: team.isAdmin(me) || r.approverId === me.id })) : [], canAssign: team.isAdmin(me), approverUsers: team.isAdmin(me) ? team.approverUsers(building).filter(u => u.id !== me.id) : [] });
        }
        if (p === '/api/material-requisitions' && req.method === 'POST') {
          const body = await readBody(req), building = body.building || (me.buildings === '*' ? 'b1' : me.buildings[0]);
          if (!/^b\d+$/.test(building) || (me.buildings !== '*' && !me.buildings.includes(building))) return send(res, 403, { error: 'You do not have access to this building' });
          const key = (building === 'b1' ? '' : building + '__') + 'erp_material_requisitions';
          if (!team || !team.canWrite(me, key)) return send(res, 403, { error: 'Your account does not allow requisition submission' });
          const current = readKey(key); let value = current && current.value;
          if (typeof value === 'string') { try { value = JSON.parse(value); } catch (e) { value = null; } }
          value = value && typeof value === 'object' ? value : { requests: [] };
          value.requests = Array.isArray(value.requests) ? value.requests : [];
          if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) return send(res, 400, { error: 'A requisition must contain 1-50 material lines' });
          const items = body.items.map((x, i) => { if (!x || typeof x !== 'object' || Array.isArray(x)) throw Object.assign(new Error('Material line ' + (i+1) + ' is invalid'), { status:400 }); const name = String(x.name || '').trim().slice(0,120), unit = String(x.unit || '').trim().slice(0,20), qty = Number(x.qty); if (!name || !Number.isFinite(qty) || qty <= 0 || qty > 100000000) throw Object.assign(new Error('Material line ' + (i+1) + ' needs a name and positive quantity'), { status:400 }); return { name, unit, qty: Math.round(qty*1000)/1000 }; });
          const stage = body.stage === undefined ? 'stage1Floors' : body.stage;
          if (!['stage1Floors','stage2Floors'].includes(stage)) return send(res, 400, { error: 'Choose Stage 1 or Stage 2' });
          const floor = String(body.floor || '').trim();
          if (!/^(G-F|[1-7]-F|PH)$/.test(floor)) return send(res, 400, { error: 'Choose a valid floor level' });
          const stateKey = (building === 'b1' ? '' : building + '__') + 'muscat_erp_state_v1', stateRec = readKey(stateKey);
          if (stateRec) {
            let state = stateRec.value; if (typeof state === 'string') { try { state = JSON.parse(state); } catch (e) { state = null; } }
            const pd = state && state.projectData, floors = pd && pd[stage];
            if (Array.isArray(floors) && floors.length) {
              const floorKey = floor === 'G-F' ? 'GROUND FLOOR' : floor === 'PH' ? 'PENTHOUSE' : 'FLOOR ' + floor.replace(/-F$/, '');
              if (!floors.some(f => f.key === floorKey)) return send(res, 400, { error: 'The selected floor does not belong to the selected construction stage' });
            }
          }
          const request = { id: 'MR-' + clock().getTime().toString(36).toUpperCase() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase(), source: 'office', items, stage, floor, building, notes: String(body.notes || '').trim().slice(0,500), status: 'Pending', createdAt: clock().toISOString(), createdBy: me.name, createdById: me.id };
          value.requests.push(request); const saved = writeKey(key, JSON.stringify(value), current ? current.version : 0); logActivity(me, 'submit material requisition', request.id);
          return send(res, 201, { request, version: saved.version });
        }
        if (p === '/api/material-requisitions' && req.method === 'PATCH') {
          const body = await readBody(req), building = body.building || (me.buildings === '*' ? 'b1' : me.buildings[0]);
          if (body.action === 'assign' && (!team || !team.isAdmin(me))) return send(res, 403, { error: 'Only Owner/Admin can assign an approver' });
          if (!/^b\d+$/.test(building) || (me.buildings !== '*' && !me.buildings.includes(building))) return send(res, 403, { error: 'You do not have access to this building' });
          const key = (building === 'b1' ? '' : building + '__') + 'erp_material_requisitions';
          const current = readKey(key); let value = current && current.value;
          if (typeof value === 'string') { try { value = JSON.parse(value); } catch (e) { value = null; } }
          if (!value || !Array.isArray(value.requests)) return send(res, 404, { error: 'Requisition not found' });
          const request = value.requests.find(x => x.id === body.id); if (!request) return send(res, 404, { error: 'Requisition not found' });
          if (body.action === 'assign') {
            if (request.status !== 'Pending') return send(res, 409, { error: 'Only pending requisitions can be assigned' });
            const target = team.findActiveUser(String(body.approverId || ''));
            if (!target || (target.buildings !== '*' && !target.buildings.includes(building))) return send(res, 400, { error: 'Choose an active user assigned to this building' });
            request.approverId = target.id; request.approverName = target.name; request.assignedBy = me.name; request.assignedAt = clock().toISOString();
            const assigned = writeKey(key, JSON.stringify(value), current.version); logActivity(me, 'assign material requisition approver', request.id + ' → ' + target.name);
            return send(res, 200, { request, version: assigned.version });
          }
          const activeAssignee = request.approverId && team && team.findActiveUser(request.approverId);
          if (!team || (!team.isAdmin(me) && (request.approverId !== me.id || !activeAssignee || (activeAssignee.buildings !== '*' && !activeAssignee.buildings.includes(building))))) return send(res, 403, { error: 'Only Owner/Admin or the active user assigned to this requisition can approve or reject it' });
          if (request.status !== 'Pending') return send(res, 409, { error: 'This requisition has already been decided' });
          if (!['Approved','Rejected'].includes(body.status)) return send(res, 400, { error: 'Decision must be Approved or Rejected' });
          if (body.status === 'Approved' && request.source === 'office') {
            const stateKey = (building === 'b1' ? '' : building + '__') + 'muscat_erp_state_v1', stateRec = readKey(stateKey);
            if (stateRec) {
              let state = stateRec.value; if (typeof state === 'string') { try { state = JSON.parse(state); } catch (e) { state = null; } }
              if (state && state.projectData) {
                const pd = state.projectData; pd.materials = Array.isArray(pd.materials) ? pd.materials : [];
                const floorKey = request.floor === 'G-F' ? 'GROUND FLOOR' : request.floor === 'PH' ? 'PENTHOUSE' : 'FLOOR ' + String(request.floor).replace(/-F$/, '');
                const floorRecord = (Array.isArray(pd[request.stage]) ? pd[request.stage] : []).find(f => f.key === floorKey);
                const floorTitle = floorRecord ? floorRecord.title : request.floor;
                (request.items || []).forEach((item, index) => {
                  const requestId = request.id + ':' + index;
                  if (!pd.materials.some(m => m.requestId === requestId)) pd.materials.push({ no: pd.materials.length + 1, requestId, floor: floorTitle, floorCode: request.floor, stage: request.stage, flat: '', workCategory: 'Office requisition', itemMaterial: item.name, unit: item.unit, qtyRequired: item.qty, qtyReceived: 0, balance: item.qty, status: 'Pending', supplier: '', expectedDate: '', remarks: 'Approved requisition ' + request.id + ' by ' + me.name });
                });
                state.savedAt = clock().toISOString(); writeKey(stateKey, JSON.stringify(state), stateRec.version);
              }
            }
          }
          request.status = body.status; request.decidedAt = clock().toISOString(); request.decidedBy = me.name; request.decidedById = me.id; request.decisionNote = String(body.note || '').trim().slice(0,300);
          const saved = writeKey(key, JSON.stringify(value), current.version); logActivity(me, body.status.toLowerCase() + ' material requisition', request.id);
          return send(res, 200, { request, version: saved.version });
        }
        if (p === '/api/inventory/move' && req.method === 'POST') {
          const body = await readBody(req);
          const building = String(body.building || (me.buildings === '*' ? 'b1' : me.buildings[0]) || '');
          if (!/^b\d+$/.test(building) || (me.buildings !== '*' && !me.buildings.includes(building)) || !team.buildings().some(b => b.id === building && !b.archived)) return send(res, 403, { error: 'You do not have access to this active building' });
          const stockKey = (building === 'b1' ? '' : building + '__') + 'erp_inventory_pro';
          if (!team || !team.canWrite(me, stockKey)) return send(res, 403, { error: 'Your account does not allow stock movements in this building' });
          const movementId = String(body.movementId || '').trim(), type = body.type;
          if (!/^[A-Za-z0-9._:-]{8,100}$/.test(movementId)) return send(res, 400, { error: 'A valid movement idempotency key is required' });
          if (!['IN','OUT'].includes(type)) return send(res, 400, { error: 'Movement must be Receive Stock or Issue to Site' });
          const qty = Number(body.qty);
          if (!Number.isFinite(qty) || qty <= 0 || qty > 1000000000) return send(res, 400, { error: 'Quantity must be greater than zero and within the supported range' });
          const current = readKey(stockKey);
          if (!current) return send(res, 404, { error: 'Stock register not found for this building' });
          let stock = current.value;
          if (typeof stock === 'string') { try { stock = JSON.parse(stock); } catch (e) { stock = null; } }
          if (!stock || !Array.isArray(stock.items)) return send(res, 422, { error: 'Stock register data is invalid' });
          if (!Array.isArray(stock.moves)) stock.moves = [];
          const item = stock.items.find(i => i && (i.id === body.itemId || i.code === body.itemCode));
          if (!item || item.active === false) return send(res, 404, { error: 'Active stock item not found' });
          if (!Number.isFinite(Number(item.qty)) || Number(item.qty) < 0) return send(res, 422, { error: 'Stock item quantity is invalid' });
          const requestId = String(body.requestId || '').trim();
          const movementNote = String(body.note || '').trim().slice(0,300);
          const duplicate = stock.moves.find(m => m.movementId === movementId);
          if (duplicate && (duplicate.id !== item.id || duplicate.type !== type || Number(duplicate.qty) !== qty || String(duplicate.requestId || '') !== requestId || String(duplicate.note || '') !== movementNote || String(duplicate.building || building) !== building)) return send(res, 409, { error: 'Movement id was already used for a different stock transaction' });
          if (type === 'OUT' && body.requestId) return send(res, 400, { error: 'A requisition reference can only be used when receiving stock' });
          if (!duplicate && type === 'OUT' && qty > Number(item.qty || 0)) return send(res, 400, { error: 'Only ' + (Number(item.qty) || 0) + ' ' + item.unit + ' of ' + item.name + ' in stock' });
          let material = null, stateRec = null, state = null, materialKey = '';
          if (type === 'IN' && requestId) {
            const sep = requestId.lastIndexOf(':');
            const reqId = sep > 0 && /^\d+$/.test(requestId.slice(sep + 1)) ? requestId.slice(0, sep) : requestId;
            const reqKey = (building === 'b1' ? '' : building + '__') + 'erp_material_requisitions';
            const reqRec = readKey(reqKey); let ledger = reqRec && reqRec.value;
            if (typeof ledger === 'string') { try { ledger = JSON.parse(ledger); } catch (e) { ledger = null; } }
            const approved = ledger && Array.isArray(ledger.requests) && ledger.requests.find(r => r.id === reqId && r.status === 'Approved');
            if (!approved) return send(res, 403, { error: 'Stock can only be received against an approved material requisition' });
            materialKey = (building === 'b1' ? '' : building + '__') + 'muscat_erp_state_v1';
            stateRec = readKey(materialKey);
            if (!stateRec) return send(res, 404, { error: 'Project material register not found for this building' });
            state = stateRec.value;
            if (typeof state === 'string') { try { state = JSON.parse(state); } catch (e) { state = null; } }
            const materials = state && state.projectData && Array.isArray(state.projectData.materials) ? state.projectData.materials : null;
            material = materials && materials.find(m => m.requestId === requestId);
            if (!material) return send(res, 404, { error: 'The referenced requisition line was not found in this building' });
            const index = sep > 0 && /^\d+$/.test(requestId.slice(sep + 1)) ? Number(requestId.slice(sep + 1)) : 0;
            const requestedItem = (approved.items || [])[index];
            if (!requestedItem || String(requestedItem.name).toLowerCase() !== String(material.itemMaterial).toLowerCase() || String(requestedItem.unit || '').toLowerCase() !== String(material.unit || '').toLowerCase()) return send(res, 409, { error: 'Requisition item does not match the project material line' });
            if (String(item.name).toLowerCase() !== String(material.itemMaterial).toLowerCase() || String(item.unit).toLowerCase() !== String(material.unit || '').toLowerCase()) return send(res, 400, { error: 'Choose the matching stock item and unit for this requisition line' });
            const alreadyMoved = stock.moves.filter(m => m.type === 'IN' && m.requestId === requestId).reduce((sum,m) => sum + (Number(m.qty) || 0), 0);
            const received = Math.max(Number(material.qtyReceived) || 0, alreadyMoved);
            const balance = Math.max(0, (Number(material.qtyRequired) || 0) - received);
            if (!duplicate && qty > balance) return send(res, 400, { error: 'Receipt exceeds the remaining requisition quantity of ' + balance + ' ' + material.unit });
            if (duplicate) {
              material.qtyReceived = Math.max(Number(material.qtyReceived) || 0, alreadyMoved);
            } else {
              material.qtyReceived = Math.round((received + qty) * 1000) / 1000;
            }
            material.balance = Math.max(0, Math.round(((Number(material.qtyRequired) || 0) - material.qtyReceived) * 1000) / 1000);
            material.status = material.balance <= 0 ? 'Received' : (material.qtyReceived > 0 ? 'Partially Received' : 'Pending');
          }
          const movementStage = material && material.stage || String(body.stage || '');
          const movementFloor = material && material.floorCode || String(body.floor || '');
          if (duplicate && (String(duplicate.stage || '') !== movementStage || String(duplicate.floor || '') !== movementFloor)) return send(res, 409, { error: 'Movement id was already used for a different stock transaction' });
          if (!duplicate) {
            item.qty = Math.round(((Number(item.qty) || 0) + (type === 'IN' ? qty : -qty)) * 1000) / 1000;
            stock.moves.push({ movementId, date: muscatNow().date, id: item.id, type, qty: Math.round(qty * 1000) / 1000, requestId: requestId || '', building, stage: movementStage, floor: movementFloor, note: movementNote, createdBy: me.name, createdById: me.id });
            writeKey(stockKey, JSON.stringify(stock), current.version);
          }
          if (material && stateRec) { state.savedAt = clock().toISOString(); writeKey(materialKey, JSON.stringify(state), stateRec.version); }
          logActivity(me, type === 'IN' ? 'receive stock' : 'issue stock', item.code + ' ' + qty + ' ' + item.unit + (requestId ? ' against ' + requestId : ''));
          const updated = readKey(stockKey);
          return send(res, duplicate ? 200 : 201, { item, movement: duplicate || stock.moves[stock.moves.length - 1], material, duplicate: !!duplicate, version: updated ? updated.version : current.version });
        }
        if (p === '/api/workforce-assets' && req.method === 'GET') {
          if (!team || !team.canRead(me, 'erp_workforce_assets')) return send(res, 403, { error: 'Your account does not allow workforce and asset register access' });
          const saved = readKey('erp_workforce_assets');
          const value = saved && saved.value && Array.isArray(saved.value.records) ? saved.value : { records: [], counters: {} };
          const visible = Object.assign({}, value, { records: value.records.filter(r => !r.building || me.buildings === '*' || me.buildings.includes(r.building)) });
          return send(res, 200, { value: visible, version: saved ? saved.version : 0 });
        }
        if (p === '/api/workforce-assets' && req.method === 'POST') {
          if (!team || !team.canWrite(me, 'erp_workforce_assets')) return send(res, 403, { error: 'Your account does not allow workforce and asset register changes' });
          const body = await readBody(req);
          const kind = body.kind, type = body.type;
          const prefixes = kind === 'worker' ? { employee: 'EMP', contractor: 'CON', daily: 'LAB' } : kind === 'asset' ? { tool: 'TOL', machine: 'MAC', vehicle: 'VEH' } : null;
          if (!prefixes || !prefixes[type]) return send(res, 400, { error: 'Invalid record classification' });
          if (!String(body.name || '').trim() || String(body.name).length > 120) return send(res, 400, { error: 'A name of 1-120 characters is required' });
          if (!body.building && !team.isAdmin(me)) return send(res, 400, { error: 'Choose a building for this record; only Owner/Admin can create company-wide records' });
          if (body.building && (!/^b\d+$/.test(body.building) || (me.buildings !== '*' && !me.buildings.includes(body.building)) || !team.buildings().some(b => b.id === body.building && !b.archived))) return send(res, 403, { error: 'Choose an active building you are assigned to' });
          if (body.photo && (typeof body.photo !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(body.photo) || body.photo.length > 12 * 1024 * 1024)) return send(res, 400, { error: 'Photo must be a supported image no larger than 12 MB' });
          if (body.photos !== undefined && (!Array.isArray(body.photos) || body.photos.length > 8 || body.photos.some(photo => typeof photo !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(photo) || photo.length > 12 * 1024 * 1024))) return send(res, 400, { error: 'Asset photos must be up to 8 supported images, each no larger than 12 MB' });
          if (kind === 'asset' && body.ownership !== undefined && !['owned', 'rented'].includes(body.ownership)) return send(res, 400, { error: 'Invalid asset ownership type' });
          if (kind === 'asset') {
            const validDate = v => !v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0,10) === v);
            for (const field of ['start','expectedReturn','actualReturn','serviceDate','nextServiceDate']) if (!validDate(body[field])) return send(res, 400, { error: 'Invalid asset date: ' + field });
            if (body.deposit !== undefined && body.deposit !== '' && (!Number.isFinite(Number(body.deposit)) || Number(body.deposit) < 0)) return send(res, 400, { error: 'Security deposit must be zero or more' });
            if (body.start && body.expectedReturn && body.expectedReturn < body.start) return send(res, 400, { error: 'Expected return cannot be before rental start' });
            if (body.period !== undefined && !['Daily','Weekly','Monthly'].includes(body.period)) return send(res, 400, { error: 'Rental period must be Daily, Weekly or Monthly' });
            if (body.rate !== undefined && body.rate !== '' && (!Number.isFinite(Number(body.rate)) || Number(body.rate) <= 0)) return send(res, 400, { error: 'Rental rate must be greater than zero' });
            if (body.actualReturn && body.start && body.actualReturn < body.start) return send(res, 400, { error: 'Actual return cannot be before rental start' });
          }
          if (kind === 'asset' && body.ownership === 'rented' && (!String(body.renter || '').trim() || !body.start || !body.expectedReturn || !(Number(body.rate) > 0))) return send(res, 400, { error: 'Rented assets require supplier, start date, expected return and a positive rental rate' });
          if (kind === 'worker') {
            for (const field of ['salary','rate','daysWorked','contractValue']) if (body[field] !== undefined && body[field] !== '' && (!Number.isFinite(Number(body[field])) || Number(body[field]) < 0)) return send(res, 400, { error: field + ' must be a non-negative number' });
          }
          const key = 'erp_workforce_assets', current = readKey(key);
          const value = current && current.value && Array.isArray(current.value.records) ? current.value : { records: [], counters: {} };
          const prefix = prefixes[type];
          const used = value.records.map(r => r && r.code).filter(c => typeof c === 'string');
          let highest = Number(value.counters && value.counters[prefix]) || 0;
          used.forEach(code => { const match = new RegExp('^' + prefix + '(\\d{3})$').exec(code); if (match) highest = Math.max(highest, Number(match[1])); });
          if (highest >= 999) return send(res, 409, { error: 'This three-digit code series is full. Existing codes will not be changed.' });
          const code = prefix + String(highest + 1).padStart(3, '0');
          if (used.includes(code) || code.slice(3) === '000') return send(res, 409, { error: 'Code collision; retry the record creation' });
          value.counters = Object.assign({}, value.counters, { [prefix]: highest + 1 });
          const record = Object.assign({}, body, { code, status: kind === 'asset' ? 'available' : 'active', createdAt: clock().toISOString() });
          delete record.kind;
          value.records.push(Object.assign({ kind }, record));
          const saved = writeKey(key, value, current ? current.version : 0);
          logActivity(me, 'create ' + kind, code + ' ' + String(record.name).slice(0, 80));
          return send(res, 201, { record: Object.assign({ kind }, record), version: saved.version });
        }
        if (p === '/api/workforce-assets/event' && req.method === 'POST') {
          if (!team || !team.canWrite(me, 'erp_workforce_assets')) return send(res, 403, { error: 'Your account does not allow workforce and asset register changes' });
          const body = await readBody(req), current = readKey('erp_workforce_assets');
          if (!current || !current.value || !Array.isArray(current.value.records)) return send(res, 404, { error: 'Record not found' });
          const record = current.value.records.find(r => r.code === body.code);
          if (!record || record.status === 'inactive' || (record.building && me.buildings !== '*' && !me.buildings.includes(record.building))) return send(res, 404, { error: 'Active record not found' });
          const clientEventId = String(body.clientEventId || '').trim();
          if (!clientEventId) return send(res, 400, { error: 'An event idempotency key is required' });
          if (clientEventId.length > 100 || !/^[A-Za-z0-9._:-]+$/.test(clientEventId)) return send(res, 400, { error: 'Invalid event idempotency key' });
          const date = String(body.date || '').trim();
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + 'T00:00:00Z')) || new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date) return send(res, 400, { error: 'A valid event date is required (YYYY-MM-DD)' });
          const note = String(body.notes || '').trim().slice(0, 500);
          const amount = body.amount === undefined || body.amount === '' ? 0 : Number(body.amount);
          if (!Number.isFinite(amount) || amount < 0 || amount > 100000000) return send(res, 400, { error: 'Amount must be a valid non-negative number' });
          const eventFingerprint = event => {
            const intent = event.type === 'attendance'
              ? [event.type, event.date, event.status || '', event.notes || '']
              : event.type === 'payment'
                ? [event.type, event.date, Number(event.amount) || 0, event.reference || '', event.period || '', event.notes || '']
                : [event.type, event.date, event.action || '', Number(event.amount) || 0, Number(event.hours) || 0, Number(event.litres) || 0, event.location || '', event.custodian || '', event.notes || ''];
            return crypto.createHash('sha256').update(JSON.stringify(intent)).digest('hex');
          };
          const proposedEvent = { type: body.type, date, status: body.status, action: body.action, amount, reference: String(body.reference || '').trim().slice(0, 100), period: String(body.period || '').trim().slice(0, 80), hours: body.hours === undefined || body.hours === '' ? 0 : Number(body.hours), litres: body.litres === undefined || body.litres === '' ? 0 : Number(body.litres), location: String(body.location || '').trim().slice(0, 160), custodian: String(body.custodian || '').trim().slice(0, 120), notes: note };
          const proposedFingerprint = eventFingerprint(proposedEvent);
          const event = { id: crypto.randomBytes(12).toString('hex'), clientEventId: clientEventId || undefined, clientEventFingerprint: clientEventId ? proposedFingerprint : undefined, date, notes: note, createdAt: clock().toISOString(), createdBy: me.name };
          const existingEvent = clientEventId && (record.history || []).concat(record.attendance || [], record.payments || []).find(e => e.clientEventId === clientEventId);
          if (existingEvent) {
            const savedFingerprint = existingEvent.clientEventFingerprint || eventFingerprint(existingEvent);
            if (savedFingerprint !== proposedFingerprint) return send(res, 409, { error: 'Event id was already used for a different activity; use a new event id' });
            return send(res, 200, { record, event: existingEvent, duplicate: true });
          }
          if (body.type === 'attendance' && record.kind === 'worker') {
            const allowed = { present: 1, 'half-day': 0.5, absent: 0, leave: 0 };
            if (!Object.prototype.hasOwnProperty.call(allowed, body.status)) return send(res, 400, { error: 'Attendance status must be present, half-day, absent or leave' });
            const days = allowed[body.status];
            const rate = Number(record.rate) || 0;
            Object.assign(event, { type: 'attendance', status: body.status, days, rate, payable: Math.round(days * rate * 1000) / 1000 });
            record.attendance = Array.isArray(record.attendance) ? record.attendance : [];
            if (record.attendance.some(x => x.date === date)) return send(res, 409, { error: 'Attendance has already been recorded for this worker and date' });
            record.attendance.push(event);
            if (record.attendanceOpeningDays === undefined) record.attendanceOpeningDays = Number(record.daysWorked) || 0;
            record.daysWorked = Math.round((record.attendanceOpeningDays + record.attendance.reduce((sum, x) => sum + (Number(x.days) || 0), 0)) * 2) / 2;
          } else if (body.type === 'payment' && record.kind === 'worker' && ['employee', 'contractor', 'daily'].includes(record.type)) {
            if (!(amount > 0)) return send(res, 400, { error: 'Payment amount must be greater than zero' });
            Object.assign(event, { type: 'payment', amount: Math.round(amount * 1000) / 1000, reference: String(body.reference || '').trim().slice(0, 100), period: String(body.period || '').trim().slice(0, 80) });
            record.payments = Array.isArray(record.payments) ? record.payments : [];
            record.payments.push(event);
          } else if (body.type === 'asset-log' && record.kind === 'asset') {
            const actions = ['maintenance', 'repair', 'fuel', 'rental-payment', 'usage', 'transfer', 'issue', 'return'];
            if (!actions.includes(body.action)) return send(res, 400, { error: 'Choose a valid asset activity' });
            if (body.action === 'rental-payment' && record.ownership !== 'rented') return send(res, 400, { error: 'Rental payments can only be recorded for rented assets' });
            if (body.action === 'rental-payment' && !(amount > 0)) return send(res, 400, { error: 'Rental payment must be greater than zero' });
            if (body.action === 'return' && record.start && date < record.start) return send(res, 400, { error: 'Return date cannot be before rental start' });
            const hours = body.hours === undefined || body.hours === '' ? 0 : Number(body.hours);
            const litres = body.litres === undefined || body.litres === '' ? 0 : Number(body.litres);
            if (!Number.isFinite(hours) || hours < 0 || !Number.isFinite(litres) || litres < 0) return send(res, 400, { error: 'Hours and fuel litres must be non-negative numbers' });
            Object.assign(event, { type: 'asset-log', action: body.action, amount: Math.round(amount * 1000) / 1000, hours, litres, location: String(body.location || '').trim().slice(0, 160), custodian: String(body.custodian || '').trim().slice(0, 120) });
            record.history = Array.isArray(record.history) ? record.history : [];
            record.history.push(event);
            if (body.action === 'maintenance' || body.action === 'repair') { record.maintenance = note || body.action; record.status = 'maintenance'; }
            if (body.action === 'transfer' && event.location) record.location = event.location;
            if (body.action === 'issue') { record.status = 'assigned'; if (event.custodian) record.custodian = event.custodian; }
            if (body.action === 'return') { record.custodian = ''; record.status = record.ownership === 'rented' ? 'returned' : 'available'; if (record.ownership === 'rented') record.actualReturn = date; }
          } else return send(res, 400, { error: 'Event type does not match this record' });
          const saved = writeKey('erp_workforce_assets', current.value, current.version);
          logActivity(me, 'register event', body.code + ' ' + body.type);
          return send(res, 201, { record, event, version: saved.version });
        }
        if (p === '/api/workforce-assets' && req.method === 'PATCH') {
          if (!team || !team.canWrite(me, 'erp_workforce_assets')) return send(res, 403, { error: 'Your account does not allow workforce and asset register changes' });
          const body = await readBody(req), current = readKey('erp_workforce_assets');
          if (!current || !current.value || !Array.isArray(current.value.records)) return send(res, 404, { error: 'Record not found' });
          const record = current.value.records.find(r => r.code === body.code);
          if (!record || (record.building && me.buildings !== '*' && !me.buildings.includes(record.building))) return send(res, 404, { error: 'Record not found' });
          if (body.status !== undefined) {
            const allowedStatuses = record.kind === 'asset' ? ['available', 'assigned', 'active', 'maintenance', 'out-of-service', 'returned', 'inactive'] : ['active', 'inactive'];
            if (!allowedStatuses.includes(body.status)) return send(res, 400, { error: 'Invalid status' });
            record.status = body.status;
            if (body.status === 'returned' && record.ownership === 'rented' && !record.actualReturn) record.actualReturn = clock().toISOString().slice(0, 10);
          }
          if (body.updates !== undefined) {
            if (!body.updates || typeof body.updates !== 'object' || Array.isArray(body.updates)) return send(res, 400, { error: 'Invalid record updates' });
            const workerFields = ['name','trade','phone','salary','rate','daysWorked','contractValue','notes','stage','building','photo'];
            const assetFields = ['ownership','name','serial','photo','photos','purchase','renter','renterContact','start','expectedReturn','rate','period','deposit','payment','actualReturn','location','stage','building','custodian','maintenance','serviceDate','nextServiceDate'];
            const allowed = record.kind === 'worker' ? workerFields : assetFields;
            for (const [field, value] of Object.entries(body.updates)) {
              if (field === 'kind' || field === 'type') { if (value !== record[field]) return send(res, 400, { error: 'Record classification cannot be changed' }); else continue; }
              if (!allowed.includes(field)) return send(res, 400, { error: 'Field cannot be changed: ' + field });
              if (field === 'photo' && value && (typeof value !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(value) || value.length > 12 * 1024 * 1024)) return send(res, 400, { error: 'Photo must be a supported image no larger than 12 MB' });
              if (field === 'photos' && (!Array.isArray(value) || value.length > 8 || value.some(photo => typeof photo !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(photo) || photo.length > 12 * 1024 * 1024))) return send(res, 400, { error: 'Asset photos must be up to 8 supported images, each no larger than 12 MB' });
              if (field === 'building' && !value && record.building && !team.isAdmin(me)) return send(res, 403, { error: 'Only Owner/Admin can make a building-assigned record company-wide' });
              if (field === 'building' && value && (!/^b\d+$/.test(value) || (me.buildings !== '*' && !me.buildings.includes(value)) || !team.buildings().some(b => b.id === value && !b.archived))) return send(res, 403, { error: 'Choose an active building you are assigned to' });
              record[field] = value;
            }
            if (!String(record.name || '').trim() || String(record.name).length > 120) return send(res, 400, { error: 'A name of 1-120 characters is required' });
            if (record.kind === 'worker') for (const field of ['salary','rate','daysWorked','contractValue']) if (record[field] !== undefined && record[field] !== '' && (!Number.isFinite(Number(record[field])) || Number(record[field]) < 0)) return send(res, 400, { error: field + ' must be a non-negative number' });
            if (record.kind === 'asset') {
              const validDate = v => !v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0,10) === v);
              for (const field of ['start','expectedReturn','actualReturn','serviceDate','nextServiceDate']) if (!validDate(record[field])) return send(res, 400, { error: 'Invalid asset date: ' + field });
              if (record.deposit !== undefined && record.deposit !== '' && (!Number.isFinite(Number(record.deposit)) || Number(record.deposit) < 0)) return send(res, 400, { error: 'Security deposit must be zero or more' });
              if (record.period !== undefined && !['Daily','Weekly','Monthly'].includes(record.period)) return send(res, 400, { error: 'Rental period must be Daily, Weekly or Monthly' });
              if (record.rate !== undefined && record.rate !== '' && (!Number.isFinite(Number(record.rate)) || Number(record.rate) <= 0)) return send(res, 400, { error: 'Rental rate must be greater than zero' });
              if (record.actualReturn && record.start && record.actualReturn < record.start) return send(res, 400, { error: 'Actual return cannot be before rental start' });
              if (record.start && record.expectedReturn && record.expectedReturn < record.start) return send(res, 400, { error: 'Expected return cannot be before rental start' });
            }
            if (record.kind === 'asset' && record.ownership === 'rented' && (!String(record.renter || '').trim() || !record.start || !record.expectedReturn || !(Number(record.rate) > 0))) return send(res, 400, { error: 'Rented assets require supplier, start date, expected return and a positive rental rate' });
          }
          const saved = writeKey('erp_workforce_assets', current.value, current.version);
          logActivity(me, 'update register record', body.code + (body.status ? ' ' + body.status : ''));
          return send(res, 200, { record, version: saved.version });
        }
        let m = p.match(/^\/api\/data\/([^/]+)$/);
        if (m) {
          const key = m[1];
          if (!KEY_RE.test(key)) return send(res, 400, { error: 'Key must be 1-64 chars of a-z 0-9 _ -' });
          if (req.method === 'GET') { const r = readKey(key); return r ? send(res, 200, r) : send(res, 404, { error: 'No such key' }); }
          if (req.method === 'PUT') {
            const body = await readBody(req);
            if (!('value' in body)) return send(res, 400, { error: 'Body must be {value, baseVersion?}' });
            if (/^(b\d+__)?muscat_erp_state_v1$/.test(key)) {
              const previous = readKey(key);
              const integrityError = requestMaterialIntegrityError(previous && previous.value, body.value);
              if (integrityError) return send(res, 409, { error: integrityError });
            }
            try {
              const saved = writeKey(key, body.value, body.baseVersion);
              if (me) { const k = me.id + '|' + key, now = Date.now(); if (now - (lastSave.get(k) || 0) > 30000) { lastSave.set(k, now); logActivity(me, 'save', key + ' v' + saved.version); } }
              return send(res, 200, saved);
            }
            catch (e) { if (e.status === 409) return send(res, 409, { error: 'Version conflict', current: e.current }); throw e; }
          }
          if (req.method === 'DELETE') return send(res, 405, { error: 'Delete is disabled. Use a backup restore.' });
        }
        if (p === '/api/backups' && req.method === 'GET') return send(res, 200, { backups: listBackups() });
        if (p === '/api/backups' && req.method === 'POST') { const r = makeBackup('manual'); logActivity(me, 'manual backup', r.name); return send(res, 200, r); }
        if (p === '/api/backup-status' && req.method === 'GET') return send(res, 200, status());
        if (p === '/api/backup-settings' && req.method === 'POST') {
          const body = await readBody(req);
          try { const s = setSecondFolder(body.secondFolder); logActivity(me, 'second backup folder', s.secondFolder || 'switched off'); return send(res, 200, s); }
          catch (e) { return send(res, e.status || 400, { error: e.message }); }
        }
        if (p === '/api/activity' && req.method === 'GET') return send(res, 200, { entries: readActivity(Math.min(500, Math.max(1, parseInt(url.searchParams.get('limit') || '200', 10) || 200))) });
        m = p.match(/^\/api\/backups\/([^/]+)$/);
        if (m && req.method === 'GET') {
          const name = m[1];
          if (!/^(daily|manual|prerestore|auto)-[\w-]+\.json$/.test(name)) return send(res, 400, { error: 'Bad backup name' });
          const f = path.join(backupDir, name);
          if (!fs.existsSync(f)) return send(res, 404, { error: 'Backup not found' });
          return send(res, 200, fs.readFileSync(f), { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"` });
        }
        m = p.match(/^\/api\/restore\/([^/]+)$/);
        if (m && req.method === 'POST') { const r = restoreBackup(m[1]); logActivity(me, 'restore', m[1]); return send(res, 200, r); }
        return send(res, 404, { error: 'Unknown API route' });
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
      if (p.startsWith('/lib/')) return serveStatic(res, path.resolve(libDir), p.slice(5));
      return serveStatic(res, path.resolve(publicDir), p.slice(1));
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error('[error]', e);
      send(res, status, { error: status === 500 ? 'Internal server error' : e.message });
    }
  });

  return { server, readKey, writeKey, listKeys, makeBackup, dailyBackupIfNeeded, schedulerTick, listBackups, restoreBackup, readActivity, logActivity, backupStatus: status, dataDir, backupDir };
}

if (require.main === module) {
  const port = parseInt(process.env.PORT || '8080', 10);
  const host = process.env.HOST || '127.0.0.1'; // local only by default
  const app = createApp({ auth: true, dataDir: process.env.DATA_DIR, backupDir: process.env.BACKUP_DIR });
  app.dailyBackupIfNeeded();
  setInterval(() => { try { app.dailyBackupIfNeeded(); } catch (e) { console.error('[backup]', e.message); } }, 3600 * 1000).unref();
  setInterval(() => app.schedulerTick(), 30 * 1000).unref(); // 00:00 Muscat daily backup and backup after saves
  app.server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Set PORT to another number.` : e.message); process.exit(1); });
  app.server.listen(port, host, () => {
    console.log(`Muscat ERP v${VERSION} running at http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
    console.log(`Data: ${app.dataDir}\nBackups: ${app.backupDir}\nPress Ctrl+C to stop.`);
  });
}

module.exports = { createApp };
