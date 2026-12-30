'use strict';
// 00:00 daily backup, backup after saves, second folder copy, activity log.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { createApp } = require('../server');

test('scheduled backups, second folder and activity log', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-b-'));
  let nowMs = Date.parse('2026-12-11T19:30:00Z'); // 23:30 in Muscat (UTC+4)
  const app = createApp({ auth: true, dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups'), now: () => new Date(nowMs) });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r)); t.after(() => app.server.close());
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const mk = () => { let cookie = ''; return async (url, body, method) => { const r = await fetch(base + url, { method: method || (body ? 'POST' : 'GET'), headers: Object.assign({ cookie }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined }); const s = r.headers.get('set-cookie'); if (s) cookie = s.split(';')[0]; return { status: r.status, body: await r.json().catch(() => ({})) }; }; };
  const admin = mk(), user = mk();
  await admin('/api/setup', { name: 'Boss', username: 'boss', password: 'password123' });
  await admin('/api/users', { name: 'Ali', username: 'ali', password: 'password123', role: 'Site Engineer', buildings: '*' });
  await user('/api/login', { username: 'ali', password: 'password123' });
  const names = () => fs.readdirSync(path.join(tmp, 'backups')).filter(n => n.endsWith('.json') && n !== 'backup-settings.json');

  await t.test('a save leads to a backup within 30 seconds, then at most one a minute', async () => {
    assert.strictEqual((await admin('/api/data/demo_key', { value: 'a' }, 'PUT')).status, 200);
    nowMs += 20000; const first = app.schedulerTick();
    assert.strictEqual(first.length, 1); assert.ok(/^auto-2026-12-11_\d{6}\.json$/.test(first[0]), first[0]);
    await admin('/api/data/demo_key', { value: 'a2' }, 'PUT');
    nowMs += 20000; assert.deepStrictEqual(app.schedulerTick(), [], 'less than a minute since the last one');
    nowMs += 45000; assert.strictEqual(app.schedulerTick().length, 1, 'now the second one');
    nowMs += 90000; assert.deepStrictEqual(app.schedulerTick(), [], 'no save, no backup');
  });
  await t.test('at 00:00 Muscat time a daily backup named with the new date is made', async () => {
    nowMs = Date.parse('2026-12-11T19:59:50Z'); assert.deepStrictEqual(app.schedulerTick(), []);
    nowMs = Date.parse('2026-12-11T20:00:05Z'); const made = app.schedulerTick();
    assert.deepStrictEqual(made, ['daily-2026-12-12.json']);
    assert.ok(names().includes('daily-2026-12-12.json'));
    nowMs += 30000; assert.deepStrictEqual(app.schedulerTick(), [], 'only once');
  });
  await t.test('second folder gets a copy and bad paths are refused', async () => {
    assert.strictEqual((await admin('/api/backup-settings', { secondFolder: 'relative/path' })).status, 400);
    const second = path.join(tmp, 'usb', 'ERP-Backups');
    let r = await admin('/api/backup-settings', { secondFolder: second }); assert.strictEqual(r.status, 200);
    await admin('/api/data/demo_key', { value: 'b' }, 'PUT'); nowMs += 61000; const made = app.schedulerTick();
    assert.ok(fs.existsSync(path.join(second, made[0])), 'copied');
    r = await admin('/api/backup-status'); assert.strictEqual(r.body.secondFolder, second); assert.strictEqual(r.body.lastCopyError, ''); assert.ok(r.body.lastCopyAt);
    fs.writeFileSync(path.join(tmp, 'afile'), 'x');
    r = await admin('/api/backup-settings', { secondFolder: path.join(tmp, 'afile', 'sub') }); assert.strictEqual(r.status, 400);
    assert.strictEqual((await admin('/api/backup-settings', { secondFolder: '' })).body.secondFolder, '');
  });
  await t.test('rolling backups are limited to the newest 120', async () => {
    for (let i = 0; i < 125; i++) { await admin('/api/data/demo_key', { value: 'v' + i }, 'PUT'); nowMs += 61000; app.schedulerTick(); }
    assert.ok(names().filter(n => n.startsWith('auto-')).length <= 120);
  });
  await t.test('activity log records sign-ins, saves and changes, and only the Admin can read it', async () => {
    const r = await admin('/api/activity?limit=500'); assert.strictEqual(r.status, 200);
    const acts = r.body.entries.map(e => e.action);
    for (const a of ['sign in', 'user added', 'save', 'daily backup']) assert.ok(acts.includes(a), a + ' missing: ' + acts.slice(0, 8));
    assert.ok(!JSON.stringify(r.body).includes('password123'));
    assert.ok(r.body.entries.filter(e => e.action === 'save' && e.user === 'boss').length <= 40, 'saves are collapsed');
    assert.strictEqual((await user('/api/activity')).status, 403);
    assert.strictEqual((await user('/api/backup-status')).status, 403);
    assert.strictEqual((await user('/api/backup-settings', { secondFolder: tmp })).status, 403);
    await user('/api/login', { username: 'ali', password: 'wrong-password' });
    assert.ok((await admin('/api/activity')).body.entries.some(e => e.action === 'sign in failed' && e.user === 'ali'));
  });
  await t.test('an auto backup can be restored like any other', async () => {
    const a = names().find(n => n.startsWith('auto-'));
    const r = await admin('/api/restore/' + a, {}, 'POST'); assert.strictEqual(r.status, 200);
  });
});
