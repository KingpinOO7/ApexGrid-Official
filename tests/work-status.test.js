'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const S = require('../public/js/work-status.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('ten statuses with the agreed progress rules', () => {
  assert.strictEqual(S.LIST.length, 10);
  assert.strictEqual(S.progressFor('Completed', 20), 100);
  assert.strictEqual(S.progressFor('Not Started', 60), 0);
  assert.strictEqual(S.progressFor('Cancelled', 60), 0);
  assert.strictEqual(S.progressFor('In-Progress', 0), 50);
  assert.strictEqual(S.progressFor('In-Progress', 35), 35);
  for (const h of S.HELD) { assert.strictEqual(S.progressFor(h, 40), 40, h); assert.strictEqual(S.statusFor(70, h), h, h); }
  assert.strictEqual(S.statusFor(100, 'In-Progress'), 'Completed');
  assert.strictEqual(S.statusFor(30, 'Cancelled'), 'In-Progress');
});
test('cancelled work does not count in the floor average; spellings are understood', () => {
  assert.strictEqual(S.overall([{ progress: 100 }, { progress: 0, status: 'Cancelled' }, { progress: 50 }]), 75);
  assert.strictEqual(S.overall([{ progress: 0, status: 'Cancelled' }]), 0);
  assert.strictEqual(S.parse('in progress'), 'In-Progress');
  assert.strictEqual(S.parse('Suspended'), 'Stopped / Suspended');
  assert.strictEqual(S.parse('hello'), '');
});
test('the Data Sheet, Data Manager and imports use the shared rules', () => {
  assert.ok(read('public/js/boot.js').indexOf('work-status.js') < read('public/js/boot.js').indexOf('app-core.js'));
  for (const f of ['app-core.js', 'bim-ops.js', 'muscat-erp.js', 'data-manager.js', 'gsheet-import.js', 'smart-excel.js']) assert.ok(/ApexStatus/.test(read('public/js/' + f)), f);
});
