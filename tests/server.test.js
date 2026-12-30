'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../server');

function setup() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-'));
  const pub = path.join(tmp, 'public'); fs.mkdirSync(pub);
  fs.writeFileSync(path.join(pub, 'index.html'), '<h1>hi</h1>');
  fs.writeFileSync(path.join(tmp, 'secret.txt'), 'SECRET');
  const app = createApp({ dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups'), publicDir: pub, libDir: path.join(tmp, 'lib') });
  return new Promise(res => app.server.listen(0, '127.0.0.1', () => {
    const base = `http://127.0.0.1:${app.server.address().port}`;
    res({ app, base, tmp, close: () => new Promise(r => app.server.close(r)) });
  }));
}
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
const put = (base, key, body, headers = {}) => fetch(`${base}/api/data/${key}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(j);

test('health and empty store', async () => {
  const s = await setup();
  const h = await fetch(s.base + '/api/health').then(j);
  assert.equal(h.status, 200); assert.equal(h.body.ok, true);
  assert.equal((await fetch(s.base + '/api/data/project').then(j)).status, 404);
  await s.close();
});

test('save, read back, versions increment', async () => {
  const s = await setup();
  let r = await put(s.base, 'project', { value: { floors: 9 }, baseVersion: 0 });
  assert.equal(r.status, 200); assert.equal(r.body.version, 1);
  r = await put(s.base, 'project', { value: { floors: 10 }, baseVersion: 1 });
  assert.equal(r.body.version, 2);
  const g = await fetch(s.base + '/api/data/project').then(j);
  assert.deepEqual(g.body.value, { floors: 10 });
  await s.close();
});

test('stale baseVersion is rejected with 409 and data is kept', async () => {
  const s = await setup();
  await put(s.base, 'k', { value: 'a', baseVersion: 0 });
  await put(s.base, 'k', { value: 'b', baseVersion: 1 });
  const r = await put(s.base, 'k', { value: 'old tab', baseVersion: 1 });
  assert.equal(r.status, 409);
  assert.equal((await fetch(s.base + '/api/data/k').then(j)).body.value, 'b');
  await s.close();
});

test('bad keys, bad JSON, missing value, delete disabled', async () => {
  const s = await setup();
  assert.equal((await put(s.base, 'Bad.Key', { value: 1 })).status, 400);
  assert.equal((await put(s.base, 'good', { nope: 1 })).status, 400);
  const bad = await fetch(s.base + '/api/data/good', { method: 'PUT', body: '{oops' }).then(j);
  assert.equal(bad.status, 400);
  assert.equal((await fetch(s.base + '/api/data/good', { method: 'DELETE' }).then(j)).status, 405);
  await s.close();
});

test('cross-origin writes are blocked', async () => {
  const s = await setup();
  const r = await put(s.base, 'x', { value: 1 }, { Origin: 'http://evil.example' });
  assert.equal(r.status, 403);
  await s.close();
});

test('data lives in the database: a stray file cannot change it', async () => {
  const s = await setup();
  await put(s.base, 'k', { value: 'one', baseVersion: 0 });
  await put(s.base, 'k', { value: 'two', baseVersion: 1 });
  assert.ok(fs.existsSync(path.join(s.app.dataDir, 'apexgrid.db')));
  fs.writeFileSync(path.join(s.app.dataDir, 'k.json'), '{"truncated":');
  const g = await fetch(s.base + '/api/data/k').then(j);
  assert.equal(g.status, 200); assert.equal(g.body.value, 'two');
  await s.close();
});

test('manual backup, restore, and pre-restore safety copy', async () => {
  const s = await setup();
  await put(s.base, 'project', { value: { v: 'good' }, baseVersion: 0 });
  const b = await fetch(s.base + '/api/backups', { method: 'POST' }).then(j);
  assert.equal(b.status, 200); assert.equal(b.body.keys, 1);
  await put(s.base, 'project', { value: { v: 'damaged' }, baseVersion: 1 });
  const r = await fetch(`${s.base}/api/restore/${b.body.name}`, { method: 'POST' }).then(j);
  assert.equal(r.status, 200);
  assert.deepEqual((await fetch(s.base + '/api/data/project').then(j)).body.value, { v: 'good' });
  const list = await fetch(s.base + '/api/backups').then(j);
  assert.ok(list.body.backups.some(x => x.name.startsWith('prerestore-')));
  await s.close();
});

test('restore rejects bad names, missing files and invalid backups', async () => {
  const s = await setup();
  assert.equal((await fetch(s.base + '/api/restore/..%2Fsecret', { method: 'POST' }).then(j)).status, 400);
  assert.equal((await fetch(s.base + '/api/restore/manual-2000-01-01.json', { method: 'POST' }).then(j)).status, 404);
  fs.writeFileSync(path.join(s.app.backupDir, 'manual-2000-01-02.json'), JSON.stringify({ app: 'other', keys: {} }));
  assert.equal((await fetch(s.base + '/api/restore/manual-2000-01-02.json', { method: 'POST' }).then(j)).status, 422);
  fs.writeFileSync(path.join(s.app.backupDir, 'manual-2000-01-03.json'), 'garbage');
  assert.equal((await fetch(s.base + '/api/restore/manual-2000-01-03.json', { method: 'POST' }).then(j)).status, 422);
  await s.close();
});

test('daily backup runs once per hour and skips an empty store', async () => {
  const s = await setup();
  assert.equal(s.app.dailyBackupIfNeeded(), null);
  await put(s.base, 'a', { value: 1, baseVersion: 0 });
  assert.ok(s.app.dailyBackupIfNeeded());
  assert.equal(s.app.dailyBackupIfNeeded(), null);
  await s.close();
});

test('backups are pruned to the last 30 daily files', async () => {
  const s = await setup();
  await put(s.base, 'a', { value: 1, baseVersion: 0 });
  for (let i = 1; i <= 35; i++) fs.writeFileSync(path.join(s.app.backupDir, `daily-2020-01-${String(i).padStart(2, '0')}.json`), '{}');
  s.app.makeBackup('daily');
  const daily = fs.readdirSync(s.app.backupDir).filter(n => n.startsWith('daily-'));
  assert.equal(daily.length, 30);
  await s.close();
});

test('static files served; path traversal blocked', async () => {
  const s = await setup();
  assert.equal(await fetch(s.base + '/').then(r => r.text()), '<h1>hi</h1>');
  for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/lib/../../secret.txt']) {
    const r = await fetch(s.base + p);
    const t = await r.text();
    assert.notEqual(t, 'SECRET', p);
  }
  assert.equal((await fetch(s.base + '/missing.js')).status, 404);
  await s.close();
});

test('concurrent saves of different keys all land', async () => {
  const s = await setup();
  await Promise.all(Array.from({ length: 20 }, (_, i) => put(s.base, 'k' + i, { value: i, baseVersion: 0 })));
  assert.equal(s.app.listKeys().length, 20);
  await s.close();
});
