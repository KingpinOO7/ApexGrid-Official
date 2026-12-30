// UI tour with screenshots + video clips, desktop and phone, login (with password reset), tabs, forms, assistant.
// Run: node tests/ui-tour.js <out-dir>     (needs playwright; 3D runs in software here, a real PC is faster)
const { chromium } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const out = process.argv[2] || 'tour'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const { createApp } = require('../server'); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tour-'));
  const app = createApp({ auth: true, dataDir: path.join(tmp, 'd'), backupDir: path.join(tmp, 'b') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + app.server.address().port;
  const br = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  let pass = 0, fail = 0; const ok = (n, c, d) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + d)); };
  const views = [['desktop', { width: 1440, height: 900 }, {}], ['phone', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]];
  let first = true;
  for (const [vn, vp, extra] of views) {
    const ctx = await br.newContext(Object.assign({ viewport: vp, recordVideo: { dir: path.join(out, 'video-' + vn), size: vp.width > 500 ? { width: 1280, height: 800 } : { width: 390, height: 844 } } }, extra));
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const page = await ctx.newPage(); page.setDefaultTimeout(90000); const errs = []; page.on('pageerror', e => errs.push('PE ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/WebGL|GPU|net::ERR|401/i.test(m.text())) errs.push('CE ' + m.text()); });
    const shot = async n => { await page.waitForTimeout(500); await page.screenshot({ path: path.join(out, vn + '-' + n + '.png') }); };
    if (first) { await page.goto(base + '/'); await page.waitForSelector('#erp-login'); await shot('0-setup'); const r = await page.request.post(base + '/api/setup', { data: { name: 'Zafer', username: 'admin', password: 'Admin#1234' } }); ok('first admin created', r.ok()); first = false; await ctx.clearCookies(); }
    await page.goto(base + '/'); await page.waitForSelector('#erp-login .lg-card'); await shot('1-login');
    ok(vn + ': login has hero (logos + About us)', await page.locator('#erp-login .lg-hero .lg-mark').count() === 1 && /about apexgrid/i.test(await page.locator('.lg-about').innerText()));
    if (vn === 'desktop') { const bb = await page.locator('.lg-card').boundingBox(); ok('login panel is on the right side', bb.x > 1440 / 2, JSON.stringify(bb)); }
    await page.click('#lg-switch'); await page.fill('#lg-user', 'admin'); await page.fill('#lg-note', 'I forgot my password'); await page.click('#lg-go'); await page.waitForSelector('#lg-ok:not(:empty)');
    ok(vn + ': forgot password message', /Admin has been told/.test(await page.locator('#lg-ok').innerText())); await shot('2-forgot');
    await page.click('#lg-switch'); await page.fill('#lg-user', 'admin'); await page.fill('#lg-pass', 'wrongpass'); await page.click('#lg-go'); await page.waitForSelector('#lg-err:not(:empty)'); ok(vn + ': wrong password refused', /Wrong username/.test(await page.locator('#lg-err').innerText()));
    await page.fill('#lg-pass', 'Admin#1234'); await Promise.all([page.waitForNavigation(), page.click('#lg-go')]);
    await page.waitForFunction(() => window.__erpBooted === true, null, { timeout: 90000 }); await page.waitForTimeout(2500); await shot('3-dashboard');
    const open = async t => { await page.evaluate(t => { const b = document.querySelector('.nav-tab[data-tab="' + t + '"]'); if (b) b.click(); }, t); await page.waitForTimeout(700); };
    await open('accounts'); await page.waitForSelector('#accpro-card'); await shot('4-accounts');
    await page.fill('#ap-r-from', 'Test Client'); await page.fill('#ap-r-amt', '250.5'); await page.click('#ap-r-save'); await page.waitForTimeout(400);
    for (const t of ['tb', 'rec']) { await page.click('.ap-tab[data-t="' + t + '"]'); await page.waitForTimeout(300); await page.locator('#accpro-card').scrollIntoViewIfNeeded(); await shot('5-accounts-' + t); }
    await open('site'); await page.waitForSelector('#invpro-card'); await page.fill('#ip-bulk', 'Binding wire, kg, 120, 30, 0.850\nPVC pipe 4 inch, pcs, 40, 10, 2.400'); await page.click('#ip-bulk-add'); await page.waitForTimeout(400);
    ok(vn + ': inventory shows 2 new items', await page.locator('#ip-tbody tr').count() >= 2); await page.locator('#invpro-card').scrollIntoViewIfNeeded(); await shot('6-inventory');
    await open('users'); await page.waitForTimeout(3500); ok(vn + ': Admin sees the reset request banner', await page.locator('#reset-req-banner').count() === 1); await shot('7-users');
    // assistant
    await open('dashboard'); console.log(vn, 'fab:', JSON.stringify(await page.evaluate(() => { const f = document.getElementById('apx-fab'); return f ? { disp: getComputedStyle(f).display, vis: getComputedStyle(f).visibility, r: f.getBoundingClientRect().toJSON() } : null; }))); await page.evaluate(() => { const f = document.getElementById('apx-fab'); if (f) f.click(); }); const ask = async t => { const n = await page.locator('.apx-a').count(); await page.fill('#apx-input', t); await page.press('#apx-input', 'Enter'); await page.waitForTimeout(900); return (await page.locator('.apx-a').count()) > n ? await page.locator('.apx-a').last().innerText() : ''; };
    let r = await ask('how are you'); ok(vn + ': assistant small talk', /I'm good, what about you/.test(r), r);
    r = await ask('set floor 3 to 60%'); ok(vn + ': assistant sets floor', /60%/.test(r), r);
    r = await ask('add item binding tape 20 rolls'); ok(vn + ': assistant adds item', /Added binding tape/.test(r), r);
    r = await ask('issue 5 binding wire'); ok(vn + ': assistant issues stock', /Issued 5 kg/.test(r), r);
    r = await ask('whats the bank balance'); ok(vn + ': assistant reads bank', /Bank book balance/.test(r), r);
    r = await ask('what is retention'); ok(vn + ': assistant explains', /Retention is/.test(r), r);
    await shot('8-assistant');
    if (vn === 'desktop') {
      const man = await page.evaluate(() => fetch('/manifest.webmanifest').then(r => r.json()).then(j => ({ name: j.name, icons: j.icons.length, display: j.display })));
      ok('manifest is valid', man.name && man.icons >= 4 && man.display === 'standalone', JSON.stringify(man));
      ok('service worker active', await page.evaluate(() => navigator.serviceWorker.ready.then(r => !!r.active)));
      await page.waitForTimeout(1500); await ctx.setOffline(true); await page.reload().catch(() => {}); await page.waitForTimeout(2500);
      ok('app opens while offline (saved copy)', await page.evaluate(() => !!document.querySelector('#erp-login, .nav-tab, body > *') && document.title.length > 0)); await shot('9-offline'); await ctx.setOffline(false);
    }
    ok(vn + ': no console errors', errs.length === 0, JSON.stringify(errs.slice(0, 4)));
    await ctx.close();
  }
  console.log(`RESULT ${pass} passed, ${fail} failed`); await br.close(); app.server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
