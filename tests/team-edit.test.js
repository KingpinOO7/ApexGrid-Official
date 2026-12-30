'use strict';
// Penthouse floor, custom unit names, building edit, per-user tabs and features.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { createApp } = require('../server');

test('penthouse, unit names, building edit, user tabs and features', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-e-'));
  const app = createApp({ auth: true, dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r)); t.after(() => app.server.close());
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const mk = () => { let cookie = ''; return async (url, body, method) => { const r = await fetch(base + url, { method: method || (body ? 'POST' : 'GET'), headers: Object.assign({ cookie }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined }); const s = r.headers.get('set-cookie'); if (s) cookie = s.split(';')[0]; return { status: r.status, body: await r.json().catch(() => ({})) }; }; };
  const admin = mk(), user = mk();
  assert.strictEqual((await admin('/api/setup', { name: 'Boss', username: 'boss', password: 'password123' })).status, 200);
  let id;
  await t.test('add with penthouse and custom names', async () => {
    await admin('/api/buildings', { name: 'Main Tower', type: 'Mixed', floors: 2, flatsPerFloor: 1, shops: 0 });   // 4.6.0: a fresh install has no building, so the first one is created here and takes id b1
    const r = await admin('/api/buildings', { name: 'Tower P', floors: 2, flatsPerFloor: 2, shops: 2, penthouse: 2, unitNames: { 'GROUND FLOOR': ['Shop A', 'Shop B', 'Shop C'], 'FLOOR 1': ['Flat 101', 'Flat 102', 'Flat 103'] } });
    assert.strictEqual(r.status, 200); id = r.body.building.id;
    const s = JSON.parse(app.readKey(id + '__muscat_erp_state_v1').value).projectData;
    assert.ok(s.stage1Floors.some(f => f.key === 'PENTHOUSE' && f.shortLabel === 'PH'));
    assert.ok(s.stage1Floors[0].title.includes('3 SHOPS'));
    assert.deepStrictEqual(s.flatReport.filter(f => f.floor === 'Floor 1').map(f => f.flat), ['Flat 101', 'Flat 102', 'Flat 103']);
    assert.deepStrictEqual(s.flatReport.filter(f => f.floor === 'Penthouse').map(f => f.flat), ['PH01', 'PH02']);
    assert.strictEqual((await admin('/api/buildings', { name: 'Dup names', floors: 1, flatsPerFloor: 1, unitNames: { 'FLOOR 1': ['A', 'a'] } })).status, 400);
  });
  await t.test('edit keeps progress and renames units', async () => {
    const key = id + '__muscat_erp_state_v1', rec = app.readKey(key), st = JSON.parse(rec.value);
    st.projectData.flatReport.find(f => f.flat === 'Flat 101').overall = 55; app.writeKey(key, JSON.stringify(st), rec.version);
    const r = await admin('/api/buildings', { id, details: { plotNo: '412', location: 'Muscat', client: 'AHD', budget: 5000, unitNames: { 'FLOOR 1': ['Flat 101', 'Flat 102 Sea View'], PENTHOUSE: ['PH-A', 'PH-B', 'PH-C'] } } });
    assert.strictEqual(r.status, 200);
    const s = JSON.parse(app.readKey(key).value);
    assert.strictEqual(s.projectData.projectDetails.plotNo, '412'); assert.strictEqual(s.erpExtras.budgetOMR, 5000);
    const f1 = s.projectData.flatReport.filter(f => f.floor === 'Floor 1');
    assert.deepStrictEqual(f1.map(f => f.flat), ['Flat 101', 'Flat 102 Sea View']); assert.strictEqual(f1[0].overall, 55);
    assert.strictEqual(s.projectData.flatReport.filter(f => f.floor === 'Penthouse').length, 3);
    assert.ok(s.projectData.flatTracker.every(x => s.projectData.flatReport.some(f => f.flat === x.flat)));
    const list = (await admin('/api/buildings')).body.buildings.find(b => b.id === id);
    assert.ok(list.details.units.some(u => u.key === 'PENTHOUSE' && u.names.length === 3));
  });
  await t.test('user tabs and features are saved and checked', async () => {
    let r = await admin('/api/users', { name: 'Ali', username: 'ali', password: 'password123', role: 'Site Engineer', buildings: '*', tabs: ['floors', 'tasks'], features: ['floors.work'] });
    assert.strictEqual(r.status, 200); assert.deepStrictEqual(r.body.user.tabs, ['floors', 'tasks']);
    assert.strictEqual((await admin('/api/users', { name: 'Bad', username: 'bad', password: 'password123', role: 'Viewer', buildings: '*', tabs: ['nope'] })).status, 400);
    assert.strictEqual((await admin('/api/users', { name: 'Bad', username: 'bad', password: 'password123', role: 'Viewer', buildings: '*', features: ['x.y'] })).status, 400);
    assert.strictEqual((await user('/api/login', { username: 'ali', password: 'password123' })).status, 200);
    assert.deepStrictEqual((await user('/api/me')).body.user.tabs, ['floors', 'tasks']);
    assert.strictEqual((await user('/api/data/' + id + '__erp_note', { value: 'x' }, 'PUT')).status, 200);
    r = await admin('/api/users', { id: r.body.user.id, features: [] });
    assert.strictEqual(r.status, 200);
    assert.strictEqual((await user('/api/data/' + id + '__erp_note', { value: 'y' }, 'PUT')).status, 403);
    assert.strictEqual((await admin('/api/users', { id: r.body.user.id, tabs: '*', features: '*' })).body.user.features, '*');
  });
});
