'use strict';
// 4.8.0: source checks for the new Command Centre, GPU quality control and safety rules.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('new scripts and stylesheet are loaded', () => {
  const boot = read('public/js/boot.js');
  for (const f of ['bim3d-quality.js', 'chart-lib.js', 'cc-intel.js']) assert.ok(boot.includes('js/' + f), f);
  assert.ok(boot.indexOf('bim3d-quality.js') < boot.indexOf('bim3d.js\''));
  assert.ok(read('public/index.html').includes('release-4-8-0.css'));
});
test('header shows the product name only', () => {
  assert.ok(/projectTitleEl\.textContent = 'ApexGrid'/.test(read('public/js/app-core.js')));
  assert.ok(/\$\('project-sub'\)\.textContent = ''/.test(read('public/js/cockpit.js')));
});
test('money notes convert baisa to OMR', () => {
  assert.ok(/num\(v\.gross\) \/ 1000; \}\); \/\/ gross is stored in baisa/.test(read('public/js/cockpit.js')));
  assert.ok(/num\(v\.gross\) \/ 1000;/.test(read('public/js/cc-intel.js')));
});
test('the assistant asks before changing floor progress and has no voice buttons', () => {
  const a = read('public/js/apexgrid.js');
  assert.ok(/__apxPending = \{ cmd: cmd/.test(a) && /Cancelled\. Nothing was changed\./.test(a));
  assert.ok(/#apx-mic, #apx-speak, #apx-lang \{ display: none !important; \}/.test(read('public/css/release-4-8-0.css')));
});
test('3D quality tiers keep shadows on real GPUs and make an environment map', () => {
  const q = read('public/js/bim3d-quality.js');
  assert.ok(/PMREMGenerator/.test(q) && /high:\s+\{[^}]*shadows: true/.test(q) && /medium:\s*\{[^}]*shadows: true/.test(q));
  assert.ok(/BIM3DQuality\.environment\(renderer, scene\)/.test(read('public/js/bim3d.js')));
});

test('4.8.1: assistant replies stay readable in light mode', () => {
  assert.ok(/html:not\(\.dark\) #apx-panel \.apx-a[^{]*\{ color: #eceae4 !important; \}/.test(read('public/css/release-4-8-0.css')));
});
