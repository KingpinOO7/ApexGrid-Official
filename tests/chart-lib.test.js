'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../public/js/chart-lib.js');
const cat = { labels: ['GF', 'F1', 'F2'], series: [{ name: 'Stage 1', values: [100, 60, 20] }, { name: 'Stage 2', values: [50, 30, 0] }], unit: '%' };
const sch = { schedule: [{ name: 'Foundation', start: '2026-02-01', end: '2026-04-01', progress: 100 }, { name: 'Structure', start: '2026-04-02', end: '2027-01-15', progress: 80 }] };
const flow = { links: [{ source: 'Stage 1', target: 'F1', value: 5 }, { source: 'F1', target: 'Completed', value: 3 }, { source: 'F1', target: 'In progress', value: 2 }] };
const pick = k => ({ category: cat, schedule: sch, flow }[C.types[k].needs]);

test('there are 24 chart types and each draws real marks from data', () => {
  const keys = Object.keys(C.types); assert.strictEqual(keys.length, 24);
  for (const k of keys) {
    const svg = C.render(k, pick(k));
    assert.ok(svg.startsWith('<svg') && /<(rect|path|circle|polygon|line)/.test(svg), k);
    assert.ok(!/NaN|undefined|Infinity/.test(svg), k + ' has a broken number');
    assert.ok(!/No data yet/.test(svg), k);
  }
});
test('with no records every chart says "No data yet" and draws nothing invented', () => {
  for (const k of Object.keys(C.types)) assert.ok(/No data yet/.test(C.render(k, {})), k);
});
test('labels are escaped and OMR keeps 3 decimals', () => {
  const s = C.render('bar', { labels: ['<b>"x"'], series: [{ name: 'Spend', values: [1234.5] }], unit: 'OMR' });
  assert.ok(!s.includes('<b>') && s.includes('1,234.500'));
});
test('CSV export carries the plotted rows', () => {
  assert.strictEqual(C.toCSV(cat).split('\n').length, 4);
  assert.strictEqual(C.toCSV(sch).split('\n').length, 3);
});
