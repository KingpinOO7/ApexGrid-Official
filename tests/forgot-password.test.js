const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const { createApp } = require('../server');
test('forgot password flow + CLI reset', async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-')), dataDir = path.join(tmp, 'd');
  const app = createApp({ auth: true, dataDir, backupDir: path.join(tmp, 'b') }); await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  t.after(() => app.server.close()); // B: a failed check must not hang the run
  const base = 'http://127.0.0.1:' + app.server.address().port, J = (u, b, c) => fetch(base + u, { method: b ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Cookie: c || '' }, body: b ? JSON.stringify(b) : undefined });
  let r = await J('/api/setup', { name: 'Boss', username: 'boss', password: 'bosspass123' }); const ck = r.headers.get('set-cookie').split(';')[0];
  r = await J('/api/users', { name: 'Foreman Ali', username: 'ali', password: 'alipass123', role: 'Site Engineer', buildings: '*' }, ck); assert.ok(r.ok, 'create user ' + r.status);
  r = await J('/api/forgot', { username: 'ali', note: 'forgot it' }); assert.strictEqual(r.status, 200); const m1 = (await r.json()).message;
  r = await J('/api/forgot', { username: 'nobody' }); assert.strictEqual((await r.json()).message, m1, 'same answer for unknown user');
  r = await J('/api/reset-requests', null, ck); const q = (await r.json()).requests; assert.strictEqual(q.length, 1); assert.strictEqual(q[0].username, 'ali');
  r = await J('/api/reset-requests'); assert.strictEqual(r.status, 401, 'needs sign in');
  const users = await (await J('/api/users', null, ck)).json(); const ali = users.users.find(u => u.username === 'ali');
  r = await J('/api/users', Object.assign({}, ali, { password: 'newtemp1234' }), ck); assert.ok(r.ok, 'admin sets temp password ' + r.status);
  r = await J('/api/reset-requests', null, ck); assert.strictEqual((await r.json()).requests.length, 0, 'request cleared');
  r = await J('/api/login', { username: 'ali', password: 'newtemp1234' }); assert.strictEqual(r.status, 200);
  for (let i = 0; i < 3; i++) r = await J('/api/forgot', { username: 'ali' }); assert.strictEqual(r.status, 429, 'rate limited');
  const out = cp.spawnSync('node', [path.join(__dirname, '..', 'tools', 'reset-password.js'), 'boss', 'cli-reset-99', dataDir]).stdout.toString(); assert.match(out, /Password changed for boss/);
});
