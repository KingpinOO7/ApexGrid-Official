'use strict';
// 4.6.0: no building on a fresh install; reset tool; Excel reader is wired into the upload.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const { createApp } = require('../server');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

async function start(dirs) {
  const tmp = dirs || fs.mkdtempSync(path.join(os.tmpdir(), 'erp-460-'));
  const app = createApp({ auth: true, dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`; let cookie = '';
  const call = async (url, body) => {
    const r = await fetch(base + url, { method: body ? 'POST' : 'GET', headers: Object.assign({ cookie }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  return { app, call, tmp };
}

test('fresh install has no building: list is empty, the reserved first slot is hidden', async (t) => {
  const { app, call } = await start(); t.after(() => app.server.close());
  await call('/api/setup', { name: 'Owner', username: 'admin', password: 'Admin#1234' });
  assert.deepStrictEqual((await call('/api/buildings')).body.buildings, []);
  const me = (await call('/api/me')).body;
  assert.strictEqual(me.buildings.length, 1);
  assert.strictEqual(me.buildings[0].name, 'No building yet');
  assert.strictEqual(me.buildings[0].placeholder, true);
});

test('the first building added takes id b1, the second b2; nothing placeholder is stored', async (t) => {
  const { app, call, tmp } = await start(); t.after(() => app.server.close());
  await call('/api/setup', { name: 'Owner', username: 'admin', password: 'Admin#1234' });
  const a = await call('/api/buildings', { name: 'Tower One', type: 'Mixed', floors: 2, flatsPerFloor: 1, shops: 0 });
  assert.strictEqual(a.body.building.id, 'b1');
  const b = await call('/api/buildings', { name: 'Tower Two', type: 'Mixed', floors: 2, flatsPerFloor: 1, shops: 0 });
  assert.strictEqual(b.body.building.id, 'b2');
  const list = (await call('/api/buildings')).body.buildings;
  assert.deepStrictEqual(list.map(x => x.name), ['Tower One', 'Tower Two']);
  assert.ok(!list.some(x => x.placeholder));
});

test('reset tool: saves a backup, empties project data, keeps company name and sign-in accounts', async (t) => {
  const { app, call, tmp } = await start(); 
  await call('/api/setup', { name: 'Owner', username: 'admin', password: 'Admin#1234' });
  await call('/api/buildings', { name: 'Tower One', type: 'Mixed', floors: 2, flatsPerFloor: 1, shops: 0 });
  await new Promise(r => app.server.close(r));
  const env = Object.assign({}, process.env), data = path.join(tmp, 'data'), backups = path.join(tmp, 'backups');
  const no = cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'reset-data.js'), '--data', data, '--backups', backups], { env });
  assert.notStrictEqual(no.status, 0, 'without --yes it must refuse');
  const ok = cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'reset-data.js'), '--yes', '--data', data, '--backups', backups], { env });
  assert.strictEqual(ok.status, 0, String(ok.stderr));
  assert.ok(fs.readdirSync(backups).some(f => /^before-reset-.*\.db$/.test(f)), 'backup copy exists');
  const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(path.join(data, 'apexgrid.db'));
  assert.strictEqual(db.prepare("SELECT COUNT(*) n FROM kv WHERE key <> 'erp_company'").get().n, 0);
  db.close();
  assert.ok(fs.existsSync(path.join(data, 'auth', 'users.json')), 'sign-in accounts kept');
  const again = await start(tmp); t.after(() => again.app.server.close());
  assert.strictEqual((await again.call('/api/login', { username: 'admin', password: 'Admin#1234' })).status, 200);
  assert.deepStrictEqual((await again.call('/api/buildings')).body.buildings, []);
});

test('Excel upload runs the content reader for sheets the old parsers do not know', () => {
  const core = read('public/js/app-core.js');
  assert.ok(/window\.SmartExcel\.apply\(nextData, matrix, sheetName/.test(core) && /window\.SmartExcel\.finish\(nextData\)/.test(core));
  assert.ok(/js\/smart-excel\.js/.test(read('public/js/boot.js')));
});
