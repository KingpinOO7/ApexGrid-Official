'use strict';
// 4.7.0: left-side tab controls, assistant bottom-right, 3D realism layer. These are source checks; the real-browser run is in evidence/4.7.0.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('tab rail moves to the left; Arabic mirrors it to the right; phones keep the top row', () => {
  const c = read('public/css/release-4-7-0.css');
  assert.ok(/min-width: 761px/.test(c) && /body > \.nav-tabs \{ right: auto !important; left: 8px !important;/.test(c));
  assert.ok(/body\[dir=rtl\] > \.nav-tabs \{ left: auto !important; right: 8px !important;/.test(c));
  assert.ok(/margin-left: 64px !important/.test(c) && /margin-right: 64px !important/.test(c));
  assert.ok(/release-4-7-0\.css/.test(read('public/index.html')));
});

test('expanded menu is drawn over the page, so the Command Centre layout does not move', () => {
  const c = read('public/css/release-4-7-0.css');
  assert.ok(/body\.nav-open > \.nav-tabs \{ width: 224px !important;/.test(c));
  assert.ok(!/body\.nav-open[^{]*\.app-shell/.test(c), 'no margin change when the menu opens');
});

test('Menu and Sign out buttons are added without touching the 14 tab buttons', () => {
  const j = read('public/js/sidebar-nav.js');
  assert.ok(/nav-toggle/.test(j) && /nav-signout/.test(j) && /tm-logout/.test(j) && /Escape/.test(j));
  assert.ok(/js\/sidebar-nav\.js/.test(read('public/js/boot.js')));
  assert.strictEqual((read('public/index.html').match(/class="nav-tab[ "]/g) || []).length, 14);
});

test('assistant sits in the far bottom-right corner', () => {
  assert.ok(/#apx-fab \{ left: auto !important; right: 16px !important; bottom: 16px !important;/.test(read('public/css/release-4-7-0.css')));
});

test('3D realism layer is loaded first, hooked once in each 3D file, and cannot break the view', () => {
  const r = read('public/js/bim3d-realism.js');
  assert.ok(/try \{[\s\S]*root\.console/.test(r));
  assert.ok(/window\.BIM3DRealism\.dress\(t, recs, mats\(\)\)/.test(read('public/js/bim3d.js')));
  assert.ok(/window\.BIM3DRealism\.muteNeighbour\(m\)/.test(read('public/js/bim3d-env.js')));
  const boot = read('public/js/boot.js');
  assert.ok(boot.indexOf('bim3d-realism.js') > -1 && boot.indexOf('bim3d-realism.js') < boot.indexOf('bim3d-env.js'));
});
