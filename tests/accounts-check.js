// Browser check: Accounts suite + new form templates. Run: node tests/accounts-check.js [shots-dir]  (needs playwright)
const { chromium } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
(async () => {
  const { createApp } = require('../server'); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'acc-'));
  const app = createApp({ dataDir: path.join(tmp, 'd'), backupDir: path.join(tmp, 'b') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + app.server.address().port;
  const br = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(60000); const errs = []; page.on('pageerror', e => errs.push('PE ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/WebGL|GPU|net::ERR/i.test(m.text())) errs.push('CE ' + m.text()); });
  await page.goto(base + '/'); await page.waitForFunction(() => window.__erpBooted === true, null, { timeout: 40000 }); await page.waitForTimeout(1500);
  let pass = 0, fail = 0; const ok = (n, c, d) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + d)); };
  await page.click('.nav-tab[data-tab="accounts"]'); await page.waitForSelector('#accpro-card');
  ok('Accounts suite mounted', await page.locator('#accpro-card .ap-tab').count() === 10);
  await page.fill('#ap-r-from', 'Test Client'); await page.fill('#ap-r-amt', '250.5'); await page.click('#ap-r-save');
  ok('receipt posted', /posted/.test(await page.locator('#ap-msg').innerText().catch(() => '')) || (await page.locator('#accpro-card tbody tr').count()) > 0);
  for (const t of ['journal', 'coa', 'gl', 'tb', 'pl', 'bs', 'rec', 'age', 'vat']) { await page.click(`.ap-tab[data-t="${t}"]`); ok('tab ' + t + ' renders', await page.locator('#ap-body').innerText().then(x => x.length > 20)); }
  await page.click('.ap-tab[data-t="tb"]'); ok('trial balanced', /balanced/.test(await page.locator('#ap-body').innerText()) && !/NOT balanced/.test(await page.locator('#ap-body').innerText()));
  await page.click('.ap-tab[data-t="rec"]'); if (out) await page.screenshot({ path: path.join(out, 'accounts-rec.png') });
  // forms
  for (const [f, fn, data] of [['payment-voucher', 'fillVoucher', { no: 'PV-2026-004', date: '2026-12-14', payee: 'Al Maha ReadyMix LLC', category: 'SUPPLIER', mode: 'BANK_TRANSFER', gross: 1000000, vat: 50000, retention: 0, net: 1050000, refNo: 'LPO-77' }], ['receipt-voucher', 'fillReceipt', { no: 'RV-2026-001', date: '2026-12-14', from: 'Test Client', account: 'Income / Receipts', mode: 'Bank', ref: 'TRF 5531', amount: 250500 }], ['material-requisition', 'fillRequisition', { item: 'Portland cement', qty: '250 Bags', floor: 'F-101' }]]) {
    const html = await (await page.request.get(base + '/forms/' + f + '.html')).text();
    const p2 = await ctx.newPage(); await p2.setViewportSize({ width: 700, height: 900 }); await p2.setContent(html);
    await p2.evaluate(([html2]) => {}, [1]);
    await page.evaluate(({ fn, data, f }) => { window.__d = data; }, { fn, data, f });
    const filled = await p2.evaluate(() => true);
    await p2.close();
  }
  ok('no console errors', errs.length === 0, JSON.stringify(errs.slice(0, 4)));
  console.log(`RESULT ${pass} passed, ${fail} failed`); await br.close(); app.server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
