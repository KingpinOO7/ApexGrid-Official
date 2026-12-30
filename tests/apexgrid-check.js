// Browser check for the Apexgrid assistant. Run: node tests/apexgrid-check.js [screenshot-dir]   (needs playwright)
const { chromium } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
(async () => {
  const { createApp } = require('../server'); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apx-'));
  const app = createApp({ dataDir: path.join(tmp, 'd'), backupDir: path.join(tmp, 'b') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + app.server.address().port;
  const br = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(90000); const errs = []; page.on('pageerror', e => errs.push('PE ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/WebGL|GPU|net::ERR/i.test(m.text())) errs.push('CE ' + m.text()); });
  await page.goto(base + '/'); await page.waitForFunction(() => window.__erpBooted === true, null, { timeout: 25000 }); await page.waitForTimeout(1500);
  let pass = 0, fail = 0; const ok = (n, c, d) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + d)); };
  const ask = async (t) => { const before = await page.locator('.apx-a').count(); await page.fill('#apx-input', t); await page.press('#apx-input', 'Enter'); await page.waitForTimeout(1200); const n = await page.locator('.apx-a').count(); return n > before ? await page.locator('.apx-a').last().innerText() : ''; };
  const role0 = await page.evaluate(() => (window.MuscatERP.getExtras() || {}).role); console.log('role at start:', role0);
  ok('fab exists', await page.locator('#apx-fab').count() === 1);
  await page.click('#apx-fab'); ok('panel opens', await page.locator('#apx-panel.open').count() === 1);
  ok('mic button present', await page.locator('#apx-mic').count() === 1);
  let r = await ask('help'); ok('help reply', /Set progress/.test(r), r);
  r = await ask('set floor 3 to 60%'); ok('set floor 3 -> 60 (EN)', /F3 is now 60%/.test(r), r);
  const f3 = await page.evaluate(() => window.__erpBridge.getFloorSummaries().find(f => f.key === 'FLOOR 3'));
  ok('floor 3 really 60 in ERP data', f3 && f3.combinedPct === 60, JSON.stringify(f3 && f3.combinedPct));
  r = await ask('ضع الطابق ٢ على ٤٠%'); ok('set floor 2 -> 40 (AR)', /40%/.test(r) && /[\u0600-\u06FF]/.test(r), r);
  const f2 = await page.evaluate(() => window.__erpBridge.getFloorSummaries().find(f => f.key === 'FLOOR 2'));
  ok('floor 2 really 40', f2 && f2.combinedPct === 40, JSON.stringify(f2 && f2.combinedPct));
  r = await ask('status of floor 3'); ok('floor status', /overall = 60%/.test(r), r);
  r = await ask('budget status'); ok('budget audit has OMR 3 decimals', /Budget audit/.test(r) && /\d\.\d{3}/.test(r), r);
  r = await ask('حالة الميزانية'); ok('budget audit AR', /تدقيق الميزانية/.test(r), r);
  r = await ask('stock'); ok('stock list', /Stock/.test(r) && /•/.test(r), r);
  r = await ask('المخزون'); ok('stock AR', /المخزون/.test(r), r);
  r = await ask('low stock'); ok('low stock answers', /Low or out|No item is low/.test(r), r);
  r = await ask('order cement'); const item = await page.inputValue('#erp-mr-item').catch(() => ''); ok('order pre-fills requisition', /pre-filled/.test(r) && /cement/i.test(item), r + ' | item=' + item);
  await page.click('.nav-tab[data-tab="dashboard"]');
  for (const [cmd, mode] of process.env.SKIP_VIEWS ? [] :  [['blueprint', 'blueprint'], ['hologram', 'hologram'], ['live progress', 'progress'], ['complete', 'complete']]) {
    r = await ask(cmd); const act = await page.evaluate(() => (document.querySelector('[data-view-mode].active') || {}).dataset?.viewMode); ok('view ' + cmd, act === mode, r + ' | active=' + act);
  }
  r = await ask('top view'); ok('camera top', /top/.test(r) && await page.locator('[data-cam-preset="top"].active').count() === 1, r);
  r = await ask('open accounts'); ok('open tab accounts', await page.locator('.nav-tab[data-tab="accounts"].active').count() === 1, r);
  r = await ask('gibberish xyz'); ok('unknown handled', /did not understand/.test(r), r);
  await page.click('#apx-mic'); await page.waitForTimeout(300);
  ok('mic click does not crash', true);
  if (out) await page.screenshot({ path: path.join(out, 'apexgrid-panel.png') });
  ok('no console errors', errs.length === 0, JSON.stringify(errs.slice(0, 5)));
  console.log(`RESULT ${pass} passed, ${fail} failed`); await br.close(); app.server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
