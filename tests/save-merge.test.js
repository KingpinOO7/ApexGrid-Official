'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const { createApp } = require('../server');
const M = require('../public/js/json-merge.js');

test('changes to different things are combined; the same value changed twice is refused', () => {
  const base = { floors: [{ key: 'F1', p: 10 }, { key: 'F2', p: 20 }], log: [{ id: 1 }] };
  const mine = { floors: [{ key: 'F1', p: 50 }, { key: 'F2', p: 20 }], log: [{ id: 1 }, { id: 2 }] };
  const theirs = { floors: [{ key: 'F1', p: 10 }, { key: 'F2', p: 80 }], log: [{ id: 1 }, { id: 3 }] };
  const r = M.three(base, mine, theirs);
  assert.ok(r.ok);
  assert.deepStrictEqual(r.value.floors.map(f => f.p), [50, 80]);
  assert.deepStrictEqual(r.value.log.map(x => x.id).sort(), [1, 2, 3]);
  assert.strictEqual(M.three({ qty: 5 }, { qty: 4 }, { qty: 9 }).ok, false);
});

async function client() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-merge-'));
  const app = createApp({ auth: false, dataDir: path.join(tmp, 'd'), backupDir: path.join(tmp, 'b') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const window = { ApexMerge: M };
  const ctx = vm.createContext({ window, location: { protocol: 'http:', reload() {} }, localStorage: { getItem: () => null, setItem() {}, length: 0, key: () => null }, console, fetch: (p, o) => fetch(base + p, o) });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'storage.js'), 'utf8'), ctx);
  const server = {
    put: (v) => fetch(base + '/api/data/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: v }) }),
    get: async () => (await (await fetch(base + '/api/data/state')).json()).value
  };
  return { app, store: window.ErpStore, server };
}

test('a change made on the server no longer blocks the next save, and is not undone by later saves', async (t) => {
  const { app, store, server } = await client(); t.after(() => app.server.close());
  await server.put(JSON.stringify({ progress: 10, stock: 100 }));
  await store.init();
  await server.put(JSON.stringify({ progress: 10, stock: 70 }));                 // e.g. stock issued on the server
  await store.set('state', JSON.stringify({ progress: 55, stock: 100 }));         // the open page saves its own edit
  assert.deepStrictEqual(JSON.parse(await server.get()), { progress: 55, stock: 70 });
  await store.set('state', JSON.stringify({ progress: 60, stock: 100 }));         // the page still shows the old stock
  assert.deepStrictEqual(JSON.parse(await server.get()), { progress: 60, stock: 70 });
});

test('a real clash is still stopped and the server value is kept', async (t) => {
  const { app, store, server } = await client(); t.after(() => app.server.close());
  await server.put(JSON.stringify({ progress: 10 }));
  await store.init();
  await server.put(JSON.stringify({ progress: 90 }));
  await assert.rejects(store.set('state', JSON.stringify({ progress: 30 })), e => e.conflict === true);
  assert.strictEqual(JSON.parse(await server.get()).progress, 90);
});
