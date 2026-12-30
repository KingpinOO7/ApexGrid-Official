const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { createApp } = require('../server'), ts = require('../twostep');
test('code matches the RFC 6238 value; used code refused', () => {
  const s = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.strictEqual(ts.code(s, 1), '287082'); assert.strictEqual(ts.check(s, '287082', 0, 59000), 1); assert.strictEqual(ts.check(s, '287082', 1, 59000), 0);
});
test('turn on, sign in with code, Admin user keeps access', async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-'));
  const app = createApp({ auth: true, dataDir: path.join(tmp, 'd'), backupDir: path.join(tmp, 'b') }); await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  t.after(() => app.server.close());
  const base = 'http://127.0.0.1:' + app.server.address().port, J = (u, b, c) => fetch(base + u, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: c || '' }, body: JSON.stringify(b) });
  const who = { username: 'boss', password: 'bosspass123' };
  let r = await J('/api/setup', Object.assign({ name: 'Boss' }, who)); const ck = r.headers.get('set-cookie').split(';')[0];
  const { secret } = await (await J('/api/2fa/start', {}, ck)).json(), now = () => Math.floor(Date.now() / 30000);
  assert.strictEqual((await J('/api/2fa/enable', { code: ts.code(secret, now()) }, ck)).status, 200);
  assert.strictEqual((await J('/api/login', who)).status, 401, 'no code');
  assert.strictEqual((await J('/api/login', Object.assign({ code: ts.code(secret, now() + 1) }, who))).status, 200);
  assert.strictEqual((await J('/api/2fa/disable', { password: 'wrong-pass' }, ck)).status, 403);
  assert.strictEqual((await J('/api/2fa/disable', { password: who.password }, ck)).status, 200);
  assert.strictEqual((await J('/api/login', who)).status, 200);
});
