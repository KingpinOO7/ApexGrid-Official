'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const os = require('node:os');
const { createApp } = require('../server');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('fresh install starts with empty project records, not sample construction data', () => {
  const source = read('public/js/app-core.js');
  const start = source.indexOf('function getInitialExcelData() {');
  const end = source.indexOf('// 2. APPLICATION STATE', start);
  assert.ok(start >= 0 && end > start, 'initial data factory is present');
  const factorySource = source.slice(start, end).replace(/\s*\/\/ =+\s*$/, '');
  const factory = vm.runInNewContext('(' + factorySource.trim() + ')');
  const data = factory();
  for (const key of ['milestones', 'stage1Floors', 'stage2Floors', 'flatTracker', 'flatReport', 'materials', 'engineerVisits']) {
    assert.deepEqual(Array.from(data[key]), [], key + ' starts empty');
  }
  assert.equal(data.projectDetails.projectName, '');
  assert.equal(data.projectDetails.plotNo, '');
  assert.equal(data.sourceLabel, 'No project data loaded');
});

test('company form fallback is ZAK Corp', () => {
  assert.match(read('public/js/print-helper.js'), /\|\| 'ZAK Corp'/);
  assert.doesNotMatch(read('public/js/print-helper.js'), /\|\| 'ApexGrid'/);
});

test('5D cost values are formatted to three OMR decimals', () => {
  const s = read('public/js/bim-ops.js');
  assert.match(s, /var fmtOMR = function \(n\).*minimumFractionDigits: 3, maximumFractionDigits: 3/);
  assert.match(s, /\['Approved budget', fmtOMR\(ov\.budget\)\]/);
  assert.match(s, /fmtOMR\(f\.bac\)/);
  assert.match(s, /fmtOMR\(i\.costTotal\)/);
});

test('phone layout allows the 2D to 3D button to wrap without clipping', () => {
  const s = read('public/css/bim.css');
  assert.match(s, /@media \(max-width: 600px\)[\s\S]*\.viewport-header \{[^}]*flex-wrap: wrap/);
  assert.match(s, /\.bim-builder-btn \{ white-space: normal/);
});

test('root favicon resource exists to avoid a missing-icon request', () => {
  const f = path.join(root, 'public/favicon.ico');
  assert.ok(fs.existsSync(f));
  assert.ok(fs.statSync(f).size > 0);
});

test('fresh install defaults contain no preloaded project budget, workforce, sign-offs or compliance examples', () => {
  const s = read('public/js/muscat-erp.js');
  assert.match(s, /budgetOMR: 0/);
  assert.match(s, /siteInCharge: ''/);
  assert.match(s, /signOffs: \[\]/);
  assert.match(s, /compliance: \[\]/);
  assert.match(s, /workforce: \[\]/);
  assert.match(s, /floors: \[\]/);
  assert.doesNotMatch(s, /Eng\. Salim Al-Harthi|Muscat Municipality|MR-2026-014|OPC Cement 50kg Bags|850000/);
});

test('server serves the root favicon successfully', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apx-favicon-'));
  const app = createApp({ dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups'), publicDir: path.join(root, 'public') });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch('http://127.0.0.1:' + app.server.address().port + '/favicon.ico');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /image\/x-icon/);
  } finally {
    await new Promise(resolve => app.server.close(resolve));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
