'use strict';
// 4.6.0: the Excel reader must work from CONTENT, whatever the template looks like.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const XLSX = require(path.join(__dirname, '..', 'lib', 'xlsx.full.min.js'));
const SX = require('../public/js/smart-excel.js');

const helpers = {
  normalizeFloorKey: t => { const up = String(t).toUpperCase(); if (up.includes('GROUND')) return 'GROUND FLOOR'; const m = up.match(/FLOOR\s*(\d+)/); return m ? 'FLOOR ' + m[1] : up.split('-')[0].trim(); },
  shortFloorLabel: t => { const up = String(t).toUpperCase(); if (up.includes('GROUND')) return 'GF'; const m = up.match(/FLOOR\s*(\d+)/); return m ? 'F' + m[1] : up.slice(0, 4); }
};
const blank = () => ({ projectDetails: {}, milestones: [], stage1Floors: [], stage2Floors: [], flatTracker: [], flatReport: [], materials: [], engineerVisits: [], rawSheets: {} });
function run(aoa, name) {
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
  const d = blank(); SX.begin('t.xlsx'); const kind = SX.apply(d, matrix, name || 'Sheet1', helpers); return { d, kind, rep: SX.lastReports()[0] };
}
const tasksOf = (list, key) => (list.find(b => b.key === key) || { tasks: [] }).tasks;

test('flat table: Floor | Work | Status | % Complete', () => {
  const { d, kind } = run([['Floor', 'Work', 'Status', '% Complete'], ['Floor 1', 'Steel Work Column', 'Completed', '100%'], ['Floor 1', 'Plaster', 'In Progress', '40%'], ['Ground Floor', 'Concrete Slab', 'Done', 100]]);
  assert.strictEqual(kind, 'work progress by floor');
  assert.strictEqual(tasksOf(d.stage1Floors, 'FLOOR 1')[0].progress, 100);
  assert.strictEqual(tasksOf(d.stage2Floors, 'FLOOR 1')[0].work, 'Plaster');
  assert.strictEqual(tasksOf(d.stage2Floors, 'FLOOR 1')[0].progress, 40);
  assert.strictEqual(tasksOf(d.stage1Floors, 'GROUND FLOOR')[0].status, 'Completed');
});

test('floor heading rows with a Work / Status / Progress table under them, odd wording', () => {
  const { d } = run([['Project Report'], [], ['Level 2'], ['Activity', 'State', 'Achieved'], ['Block work', 'ongoing', 0.5], ['Tiles', 'not started', 0], [], ['2nd floor'], ['Activity', 'State', 'Achieved'], ['Paint', 'done', 1]]);
  assert.strictEqual(tasksOf(d.stage1Floors, 'FLOOR 2')[0].progress, 50);
  assert.ok(tasksOf(d.stage2Floors, 'FLOOR 2').some(t => t.work === 'Paint' && t.progress === 100));
});

test('Arabic headers and Arabic floor names, Arabic-Indic digits', () => {
  const { d, kind } = run([['الطابق', 'العمل', 'الحالة', 'نسبة الإنجاز'], ['الطابق ٣', 'أعمال الدهان', 'جاري', '٦٠%'], ['الدور الأرضي', 'خرسانة الأعمدة', 'مكتمل', '100%']]);
  assert.strictEqual(kind, 'work progress by floor');
  assert.strictEqual(tasksOf(d.stage2Floors, 'FLOOR 3')[0].progress, 60);
  assert.strictEqual(tasksOf(d.stage1Floors, 'GROUND FLOOR')[0].status, 'Completed');
});

test('grid: floors down the side, one column per work item', () => {
  const { d, kind } = run([['', 'Column Work', 'Slab Work', 'Plaster', 'Paint'], ['Ground Floor', '100%', '100%', '20%', '0%'], ['Floor 1', '100%', '60%', '0%', '0%']]);
  assert.strictEqual(kind, 'floors by work item (grid)');
  assert.strictEqual(tasksOf(d.stage1Floors, 'FLOOR 1').find(t => t.work === 'Slab Work').progress, 60);
  assert.strictEqual(tasksOf(d.stage2Floors, 'GROUND FLOOR').find(t => t.work === 'Plaster').progress, 20);
});

test('materials sheet with any column order', () => {
  const { d, kind } = run([['Supplier', 'Qty Required', 'Material', 'UOM', 'Received'], ['Gulf Cement', 500, 'Cement 50kg', 'bag', 200], ['Oman Steel', 12, 'Rebar 16mm', 'tonne', 12], ['Total', 512, '', '', 212]]);
  assert.strictEqual(kind, 'materials');
  assert.strictEqual(d.materials.length, 2);
  assert.strictEqual(d.materials[0].balance, 300);
  assert.strictEqual(d.materials[1].unit, 'tonne');
});

test('engineer visits and project details at the top of a sheet', () => {
  const a = run([['Project Name:', 'Al Amrat Villas'], ['Plot No', '123'], ['Client', 'Mr Said'], [], ['Date', 'Engineer', 'Floor', 'Remarks'], ['12/12/2026', 'Eng Ali', 'Floor 1', 'Rebar ok']]);
  assert.strictEqual(a.kind, 'engineer visits');
  assert.strictEqual(a.d.engineerVisits[0].engineerName, 'Eng Ali');
  assert.strictEqual(a.d.projectDetails.projectName, 'Al Amrat Villas');
  assert.strictEqual(a.d.projectDetails.ownerClient, 'Mr Said');
});

test('schedule with start and end dates becomes milestones', () => {
  const { d, kind } = run([['Task', 'Start Date', 'End Date'], ['Foundation', '01/01/2026', '01/02/2026'], ['Structure', '02/02/2026', '01/06/2026']]);
  assert.strictEqual(kind, 'schedule / milestones');
  assert.strictEqual(d.milestones.length, 2);
});

test('flat column creates flat tracker rows; unknown sheets are reported, not guessed', () => {
  const a = run([['Floor', 'Flat', 'Work', 'Progress'], ['Floor 1', 'F101', 'Plaster', '30%']]);
  assert.strictEqual(a.d.flatTracker[0].flat, 'F101');
  const b = run([['hello', 'world'], ['foo', 'bar']]);
  assert.strictEqual(b.kind, null);
  assert.strictEqual(b.rep.kind, 'not recognised');
  assert.ok(b.rep.rowsRead === 2 && b.rep.cellsRead === 4);
});

test('rows without a floor go under GENERAL and are reported', () => {
  const { d, rep } = run([['Work', 'Progress'], ['Excavation', '100%']]);
  assert.strictEqual(tasksOf(d.stage1Floors, 'GENERAL')[0].progress, 100);
  assert.ok(rep.notes.some(n => /GENERAL/.test(n)));
});
