'use strict';
// 4.5.22 regression tests: each one matches a bug found in a real browser run, not only in unit logic.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { createApp } = require('../server');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

async function start() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-4522-'));
  const app = createApp({ auth: true, dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  let cookie = '';
  const call = async (url, body) => {
    const r = await fetch(base + url, { method: body ? 'POST' : 'GET', headers: Object.assign({ cookie }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  return { app, call };
}

test('every tab in the navigation can be given to a user (Workforce and Assets were refused)', async (t) => {
  const { app, call } = await start(); t.after(() => app.server.close());
  assert.strictEqual((await call('/api/setup', { name: 'Owner', username: 'admin', password: 'Admin#1234' })).status, 200);
  const html = read('public/index.html');
  const tabs = [...new Set([...html.matchAll(/class="nav-tab[^"]*"[^>]*data-tab="([a-z0-9_-]+)"/g)].map(m => m[1]))];
  assert.ok(tabs.length === 14, 'expected 14 tabs, found ' + tabs.length);
  for (const tab of tabs) {
    const r = await call('/api/users', { name: 'T ' + tab, username: 'u_' + tab, password: 'Pass#12345', role: 'Site Engineer', buildings: '*', tabs: [tab] });
    assert.strictEqual(r.status, 200, 'tab "' + tab + '" refused: ' + JSON.stringify(r.body));
  }
});

test('fresh install creates no sample vouchers', () => {
  const s = read('public/js/muscat-erp.js');
  const i = s.indexOf('function seedDefaultLedger(ledger) {'); assert.ok(i > 0);
  const body = s.slice(i, i + 400).replace(/\s+/g, ' ');
  assert.ok(/if \(ledger\.vouchers\.length > 0\) return; return;/.test(body), 'seedDefaultLedger must return before creating vouchers');
});

test('Floor-wise voucher note shows OMR with 3 decimals, never "314k"', () => {
  const s = read('public/js/cockpit.js');
  assert.ok(!/'k'\)\.join/.test(s) && /minimumFractionDigits: 3/.test(s) && /num\(v\.gross\) \/ 1000/.test(s) /* 4.8.0: gross is stored in baisa; OMR = gross / 1000 */);
});

test('duplicate Material Requisition summary is hidden; the A5 sheet is the only preview', () => {
  const h = read('public/index.html'), c = read('public/css/release-4-5-22.css');
  assert.strictEqual((h.match(/class="erp-dup-hide"/g) || []).length, 3);
  assert.ok(/release-4-5-22\.css/.test(h) && /\.erp-dup-hide\{display:none !important\}/.test(c));
  assert.ok(/id="erp-a5-preview-frame"/.test(h), 'the live A5 frame must stay');
});

test('a building with no floor records has a zero 3D budget', () => {
  assert.ok(/if \(fs && !fs\.length\) return out;/.test(read('public/js/bim3d.js')));
});

test('storage never asks for a key the server does not have, and a 401 returns to sign-in', () => {
  const s = read('public/js/storage.js');
  assert.ok(/knownKeys && !knownKeys\[key\] && !\(key in versions\)/.test(s));
  assert.ok(/r\.status === 401 && !window\.__erp401/.test(s));
  assert.ok(/r\.status === 401\) \{ location\.reload\(\); return \{\}; \}/.test(read('public/js/workforce-assets.js')));
});

test('"Updated by another user" ignores registers that reload themselves', () => {
  const s = read('public/js/team.js');
  assert.ok(/const mine = k => \/\^sys_\//.test(s) && /window\.ErpStore\.version\(k\) > 0 && \(k === 'erp_company'/.test(s));
});

test('version labels agree', () => {
  const v = read('VERSION').trim(), pkg = JSON.parse(read('package.json')).version;
  assert.strictEqual(v, pkg);
  assert.ok(read('README.md').startsWith('# ApexGrid v' + v));
  assert.ok(read('CHANGELOG.md').startsWith('## ' + v));
  assert.ok(read('WORKLOG.md').startsWith('## ' + v));
  assert.ok(read('ERP_CONTINUE_HERE.md').includes(v) && read('CONTINUE_HERE.md').includes(v) && read('public/sw.js').includes('apexgrid-' + v));
});
