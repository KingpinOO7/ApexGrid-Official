'use strict';
const test = require('node:test');
const assert = require('node:assert');
const g = require('../gsheet');
const I = require('../public/js/gsheet-import');
const ID = 'abcdefghijklmnopqrstuvwxyz012345';

test('share and published links become CSV links', () => {
  assert.strictEqual(g.toCsvUrl(`https://docs.google.com/spreadsheets/d/${ID}/edit#gid=7`), `https://docs.google.com/spreadsheets/d/${ID}/export?format=csv&gid=7`);
  assert.match(g.toCsvUrl('https://docs.google.com/spreadsheets/d/e/2PACX-abc/pubhtml'), /\/pub\?output=csv$/);
});
test('non-Google addresses are refused', () => {
  for (const bad of ['http://docs.google.com/spreadsheets/d/' + ID, 'https://127.0.0.1/x', 'https://docs.google.com.evil.com/spreadsheets/d/' + ID, 'https://x@docs.google.com/spreadsheets/d/' + ID, 'file:///etc/passwd', '']) assert.throws(() => g.toCsvUrl(bad));
  assert.ok(!g.allowedHost('evilgoogleusercontent.com'));
});
test('CSV with quotes, commas and line breaks', () => {
  assert.deepStrictEqual(I.parseCsv('a,b\r\n"x,1","say ""hi""\nthere"\r\n'), [['a', 'b'], ['x,1', 'say "hi"\nthere']]);
});
test('flat rows: heading found, merged, bad rows skipped', () => {
  const rows = I.parseCsv('My title\nFloor,Flat No,Work Item,Status,Progress %\nEx.,Flat 1,Paint,Done,\nFloor 1,Flat 101,Paint,Done,\n1st Floor,Flat 102,Paint,,٤٠%\nFloor 1,Flat 103,Paint,,500\n,,,,\n');
  const d = I.detect('flats', rows); assert.strictEqual(d.header, 1);
  const cur = [{ floor: 'FLOOR 1', flat: 'Flat 101', work: 'Paint', status: 'Not Started', progress: 0, team: 'A' }];
  const r = I.plan('flats', 'merge', cur, I.read('flats', rows, d.header, d.map));
  assert.deepStrictEqual([r.added, r.updated, r.bad.length], [1, 1, 1]);
  assert.strictEqual(r.next[0].progress, 100); assert.strictEqual(r.next[0].team, 'A'); assert.strictEqual(r.next[1].progress, 40);
  assert.strictEqual(cur[0].progress, 0, 'original data untouched');
});
test('stage tasks update the matching floor only', () => {
  const cur = [{ key: 'GROUND FLOOR', overall: 0, tasks: [{ work: 'Block Work', status: 'Not Started', progress: 0 }, { work: 'Slab', status: 'Not Started', progress: 0 }] }];
  const rows = I.parseCsv('Floor,Work,Status\nGF,block work,Completed\nFloor 99,Slab,Completed\n');
  const d = I.detect('stage1', rows), r = I.plan('stage1', 'merge', cur, I.read('stage1', rows, d.header, d.map));
  assert.deepStrictEqual([r.updated, r.bad.length, r.next[0].overall], [1, 1, 50]);
});
test('one column per work item is understood', () => {
  const cur = [{ key: 'FLOOR 1', overall: 0, tasks: [{ work: 'Block Work', status: 'Not Started', progress: 0 }, { work: 'Slab', status: 'Not Started', progress: 0 }] }];
  const rows = I.widen('stage1', I.parseCsv('Stage 1\nFloor,Block Work,Slab,Overall\nFloor 1,Completed,50%,75%\n'), cur);
  const d = I.detect('stage1', rows), r = I.plan('stage1', 'merge', cur, I.read('stage1', rows, d.header, d.map));
  assert.deepStrictEqual([r.updated, r.bad.length, r.next[0].tasks[0].progress, r.next[0].tasks[1].progress], [2, 0, 100, 50]);
});
