'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../server');

async function start() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-t-'));
  const app = createApp({ auth: true, dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const client = () => {
    let cookie = '';
    const c = async (url, body, method) => {
      const r = await fetch(base + url, { method: method || (body ? 'POST' : 'GET'), headers: Object.assign({ cookie }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
      const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    return c;
  };
  return { app, client, tmp };
}

test('logins, buildings, permissions and tasks', async (t) => {
  const { app, client, tmp } = await start();
  t.after(() => app.server.close());
  const owner = client(), eng = client(), viewer = client(), anon = client();
  let r;

  await t.test('nothing is readable before sign-in', async () => {
    for (const u of ['/api/keys', '/api/data/erp_company', '/api/tasks', '/api/buildings', '/api/users', '/api/backups', '/api/versions'])
      assert.strictEqual((await anon(u)).status, 401, u);
    assert.strictEqual((await anon('/api/me')).body.setup, true);
  });
  await t.test('first Owner setup works once only', async () => {
    assert.strictEqual((await owner('/api/setup', { name: 'Boss', username: 'boss', password: 'short' })).status, 400);
    assert.strictEqual((await owner('/api/setup', { name: 'Boss', username: 'boss', password: 'password123' })).status, 200);
    assert.strictEqual((await anon('/api/setup', { name: 'X', username: 'xxx', password: 'password123' })).status, 403);
    const stored = fs.readFileSync(path.join(tmp, 'data', 'auth', 'users.json'), 'utf8');
    assert.ok(!stored.includes('password123'));
  });
  let b2, b3, engId, viewId;
  await t.test('Owner adds buildings with blank separate data', async () => {
    await owner('/api/data/muscat_erp_state_v1', { value: 'ORIGINAL' }, 'PUT');
    await owner('/api/buildings', { name: 'Main Tower', type: 'Mixed', floors: 2, flatsPerFloor: 1, shops: 0 });   // 4.6.0: a fresh install has no building, so the first one is created here and takes id b1
    r = await owner('/api/buildings', { name: 'Tower B', type: 'Commercial', floors: 3, flatsPerFloor: 2, shops: 1, budget: 1000 }); assert.strictEqual(r.status, 200); b2 = r.body.building.id;
    b3 = (await owner('/api/buildings', { name: 'Tower C', floors: 10, flatsPerFloor: 0, shops: 0 })).body.building.id;
    assert.deepStrictEqual([b2, b3], ['b2', 'b3']);
    const st = JSON.parse((await owner(`/api/data/${b2}__muscat_erp_state_v1`)).body.value);
    assert.strictEqual(st.projectData.stage1Floors.length, 4);
    assert.strictEqual(st.projectData.flatReport.length, 6);
    assert.ok(st.projectData.stage1Floors.every(f => f.overall === 0));
    assert.strictEqual((await owner('/api/data/muscat_erp_state_v1')).body.value, 'ORIGINAL');
    assert.strictEqual((await owner('/api/buildings', { name: 'tower b', floors: 1, flatsPerFloor: 1, shops: 0 })).status, 409);
    assert.strictEqual((await owner('/api/buildings', { name: 'Bad', floors: 999, flatsPerFloor: 1, shops: 0 })).status, 400);
  });
  await t.test('users see only their buildings; roles limit writing', async () => {
    engId = (await owner('/api/users', { name: 'Eng', username: 'eng', password: 'password123', role: 'Site Engineer', buildings: [b2] })).body.user.id;
    viewId = (await owner('/api/users', { name: 'View', username: 'view', password: 'password123', role: 'Viewer', buildings: [b2] })).body.user.id;
    await eng('/api/login', { username: 'eng', password: 'password123' });
    await viewer('/api/login', { username: 'view', password: 'password123' });
    r = await eng('/api/keys'); assert.ok(r.body.keys.every(k => k.startsWith(b2 + '__') || k === 'erp_company'));
    assert.strictEqual((await eng('/api/data/muscat_erp_state_v1')).status, 403);
    assert.strictEqual((await eng(`/api/data/${b3}__muscat_erp_state_v1`)).status, 403);
    assert.strictEqual((await eng(`/api/data/${b2}__erp_changelog`, { value: '[]' }, 'PUT')).status, 200);
    assert.strictEqual((await eng(`/api/data/${b2}__muscat_erp_ledger_v1`, { value: 'x' }, 'PUT')).status, 403);
    assert.strictEqual((await eng('/api/data/erp_company', { value: 'x' }, 'PUT')).status, 403);
    assert.strictEqual((await viewer(`/api/data/${b2}__erp_changelog`, { value: 'x' }, 'PUT')).status, 403);
    assert.strictEqual((await viewer('/api/backups', {})).status, 403);
    for (const u of [owner, eng]) { assert.strictEqual((await u('/api/data/sys_tasks')).status, 403); assert.strictEqual((await u('/api/data/sys_buildings', { value: [] }, 'PUT')).status, 403); }
    assert.strictEqual((await eng('/api/backups')).status, 403);
    assert.strictEqual((await eng('/api/users', { name: 'H', username: 'hack', password: 'password123', role: 'Owner', buildings: '*' })).status, 403);
    assert.strictEqual((await eng('/api/buildings', { name: 'N', floors: 1, flatsPerFloor: 1, shops: 0 })).status, 403);
    assert.ok((await eng('/api/users')).body.users.every(u => !('username' in u) && !('hash' in u)));
  });
  await t.test('tasks can be assigned to several users and followed up', async () => {
    assert.strictEqual((await viewer('/api/tasks', { title: 'x', building: b2, assignees: [viewId] })).status, 403);
    assert.strictEqual((await eng('/api/tasks', { title: 'x', building: b3, assignees: [engId] })).status, 400);
    assert.strictEqual((await owner('/api/tasks', { title: 'x', building: b3, assignees: [engId] })).status, 400, 'assignee without access');
    assert.strictEqual((await owner('/api/tasks', { title: 'x', building: b2, assignees: [engId], due: '2026-02-30' })).status, 400);
    r = await eng('/api/tasks', { title: 'Paint 101', building: b2, assignees: [viewId, engId], priority: 'High', due: '2026-12-10' });
    assert.strictEqual(r.status, 200); const id = r.body.task.id;
    await owner('/api/tasks', { title: 'Owner only', building: 'b1', assignees: [(await owner('/api/me')).body.user.id] });
    assert.strictEqual((await viewer('/api/tasks')).body.tasks.length, 1);
    assert.strictEqual((await eng('/api/tasks')).body.tasks.length, 1);
    assert.strictEqual((await owner('/api/tasks')).body.tasks.length, 2);
    assert.strictEqual((await viewer('/api/tasks', { id, title: 'changed' })).status, 403);
    assert.strictEqual((await viewer('/api/tasks', { id, status: 'Cancelled' })).status, 403);
    r = await viewer('/api/tasks', { id, status: 'Done', note: 'finished' });
    assert.strictEqual(r.body.task.status, 'Done'); assert.strictEqual(r.body.task.notes.length, 2); assert.strictEqual(r.body.task.title, 'Paint 101');
    assert.strictEqual((await owner('/api/buildings')).body.buildings.find(b => b.id === 'b1').openTasks, 1);
  });
  await t.test('backups include buildings and tasks but never passwords', async () => {
    const name = (await owner('/api/backups', {})).body.name;
    const snap = (await owner('/api/backups/' + name)).body;
    assert.ok(snap.keys.sys_tasks && snap.keys.sys_buildings && snap.keys.b2__muscat_erp_state_v1);
    assert.ok(!JSON.stringify(snap).includes('"hash"'));
  });
  await t.test('last Owner is protected; disabling signs a user out; lockout works', async () => {
    const meId = (await owner('/api/me')).body.user.id;
    assert.strictEqual((await owner('/api/users', { id: meId, active: false })).status, 400);
    assert.strictEqual((await owner('/api/users', { id: meId, role: 'Viewer' })).status, 400);
    await owner('/api/users', { id: viewId, active: false });
    assert.strictEqual((await viewer('/api/tasks')).status, 401);
    assert.strictEqual((await eng('/api/password', { current: 'wrong', next: 'newpassword1' })).status, 403);
    assert.strictEqual((await eng('/api/password', { current: 'password123', next: 'newpassword1' })).status, 200);
    for (let i = 0; i < 5; i++) assert.strictEqual((await anon('/api/login', { username: 'eng', password: 'no' })).status, 401);
    assert.strictEqual((await anon('/api/login', { username: 'eng', password: 'newpassword1' })).status, 429);
    await eng('/api/logout', {});
    assert.strictEqual((await eng('/api/tasks')).status, 401);
  });
});
