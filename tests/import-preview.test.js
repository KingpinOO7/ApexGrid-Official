'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const SX = require('../public/js/smart-excel.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const helpers = { normalizeFloorKey: t => t, shortFloorLabel: t => t };
const blank = () => ({ projectDetails: {}, milestones: [], stage1Floors: [], stage2Floors: [], flatTracker: [], materials: [], engineerVisits: [] });
const mats = [['Material', 'Qty', 'Floor'], ['Cement', 5, 'Floor 1'], ['Cement', 5, 'Floor 1'], ['Sand', 2, 'Floor 1']];

test('repeated rows are reported and can be skipped or kept', () => {
  assert.strictEqual(SX.analyze(mats, 'M').duplicates.length, 1);
  SX.setChoices({}, true); const a = blank(); SX.apply(a, mats, 'M', helpers); assert.strictEqual(a.materials.length, 2);
  SX.setChoices({}, false); const b = blank(); SX.apply(b, mats, 'M', helpers); assert.strictEqual(b.materials.length, 3);
});
test('a column matched by hand is used', () => {
  const m = [['Work', 'Status', 'Zz'], ['Plaster', 'ongoing', '80%']];
  SX.setChoices({ S: { work: 0, status: 1, progress: 2 } }, true);
  const d = blank(); SX.apply(d, m, 'S', helpers);
  assert.strictEqual(d.stage2Floors[0].tasks[0].progress, 80);
  SX.setChoices({}, true);
});
test('the preview opens for a chosen file before anything is applied', () => {
  assert.ok(/window\.ImportPreview\.open\(wb, file\.name/.test(read('public/js/app-core.js')));
  assert.ok(/js\/import-preview\.js/.test(read('public/js/boot.js')));
});
