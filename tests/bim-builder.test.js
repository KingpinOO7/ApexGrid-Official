const test = require('node:test'); const assert = require('node:assert'); const B = require('../public/js/bim-builder.js');
// synthetic plan: 200x140 px, white page, 4 px outer wall, two inner walls, drawn dark
function plan(noise) {
  const w = 200, h = 140, g = new Uint8Array(w * h).fill(245), truth = new Uint8Array(w * h);
  const rect = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { g[y * w + x] = 20; truth[y * w + x] = 1; } };
  rect(10, 10, 190, 14); rect(10, 126, 190, 130); rect(10, 10, 14, 130); rect(186, 10, 190, 130); rect(90, 14, 94, 126); rect(14, 70, 90, 74);
  if (noise) { let s = 7; for (let i = 0; i < g.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; g[i] = Math.max(0, Math.min(255, g[i] + ((s % 41) - 20))); } }
  return { g, truth, w, h };
}
for (const noise of [false, true]) test('IoU on synthetic plan, noise=' + noise, () => {
  const p = plan(noise), v = B.vectorize(p.g, p.w, p.h), spec = B.toSpec(v.rects, 21.05, { floors: 5 });
  assert.ok(spec && spec.walls.length > 0 && spec.walls.length < 200);
  // compare in the cropped frame: truth cropped to its bbox (10..190 x 10..130)
  const cw = 180, ch = 120, t = new Uint8Array(cw * ch); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) t[y * cw + x] = p.truth[(y + 10) * p.w + (x + 10)];
  const r = B.rasterize(spec, cw, ch), score = B.iou(t, r);
  console.log('IoU noise=' + noise + ': ' + score.toFixed(3) + ', walls=' + spec.walls.length + ', footprint ' + spec.footprint.w + ' x ' + spec.footprint.d + ' m');
  assert.ok(score > 0.9, 'IoU ' + score);
  assert.ok(Math.abs(spec.footprint.w - 21.05) < 0.01);
});
test('light-on-dark plan is inverted', () => { const w = 40, h = 40, g = new Uint8Array(w * h).fill(10); for (let y = 5; y < 35; y++) for (let x = 5; x < 9; x++) g[y * w + x] = 240; const v = B.vectorize(g, w, h); assert.ok(v.rects.length >= 1); assert.ok(v.rects[0].w <= 6); });
test('empty plan gives null', () => { assert.strictEqual(B.toSpec([], 20), null); });
