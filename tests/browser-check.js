'use strict';
/*
 * Real-browser check (Playwright + Chrome). Not part of `npm test` because it needs Playwright.
 * Run:  NODE_PATH=/path/to/node_modules node tests/browser-check.js
 * Optional env: CHROME=/path/to/chrome
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { createApp } = require('../server');

const results = [];
function check(name, ok, detail) { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail && !ok ? '  -> ' + detail : '')); }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-b-'));
  const app = createApp({ dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });

  async function newPage() {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); // no internet in this test
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') page.errors.push('console: ' + m.text()); });
    page.on('dialog', d => d.accept());
    return { ctx, page };
  }
  const boot = async (page, url) => { await page.goto(url || base + '/'); await page.waitForFunction(() => window.__erpBooted === true, null, { timeout: 15000 }); await sleep(600); };
  const chipText = (page) => page.evaluate(() => (document.getElementById('erp-storage-chip') || {}).textContent || '');
  const api = (p, o) => fetch(base + p, o).then(r => r.json());

  try {
    // 1. boot ---------------------------------------------------------
    const A = await newPage();
    await boot(A.page);
    check('App boots from the server (window.__erpBooted)', true);
    check('Status chip says data is saved on the server', /server/i.test(await chipText(A.page)), await chipText(A.page));
    const missingFiles = await A.page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name).filter(n => /\/js\/|\/css\//.test(n)).map(n => n.split('/').slice(-2).join('/')));
    check('All 8 js files + 2 css files requested', missingFiles.length >= 10, missingFiles.join(','));

    // 2. tabs ---------------------------------------------------------
    const tabs = await A.page.$$eval('.nav-tab', els => els.map(e => e.dataset.tab));
    let tabOk = true, tabDetail = '';
    for (const t of tabs) {
      await A.page.click(`.nav-tab[data-tab="${t}"]`); await sleep(250);
      const act = await A.page.$$eval('.tab-panel.active', els => els.map(e => e.id));
      if (!(act.length === 1 && act[0] === 'tab-' + t)) { tabOk = false; tabDetail += ` ${t}:${act.join('|')}`; }
    }
    check(`All ${tabs.length} tabs switch correctly`, tabOk, tabDetail);

    // 3. theme --------------------------------------------------------
    await A.page.click('.nav-tab[data-tab="dashboard"]');
    const cls0 = await A.page.evaluate(() => document.documentElement.className);
    const seen = new Set([cls0]);
    for (let i = 0; i < 3; i++) { await A.page.click('#theme-toggle-btn'); await sleep(250); seen.add(await A.page.evaluate(() => document.documentElement.className)); }
    check('Theme button cycles Auto/Day/Night (>=2 distinct looks)', seen.size >= 2, [...seen].join(' | '));

    // 4. Arabic -------------------------------------------------------
    const enNav = await A.page.$eval('.nav-tab[data-tab="dashboard"]', e => e.textContent.trim());
    await A.page.click('#erp-rtl-btn'); await sleep(700);
    const arNav = await A.page.$eval('.nav-tab[data-tab="dashboard"]', e => e.textContent.trim());
    const dirAr = await A.page.evaluate(() => document.body.dir);
    await A.page.click('#erp-rtl-btn'); await sleep(700);
    const backNav = await A.page.$eval('.nav-tab[data-tab="dashboard"]', e => e.textContent.trim());
    const dirEn = await A.page.evaluate(() => document.body.dir);
    check('Arabic toggle: RTL + text translated', dirAr === 'rtl' && arNav !== enNav, `dir=${dirAr} "${enNav}" -> "${arNav}"`);
    check('Arabic toggle: English restored', dirEn === 'ltr' && backNav === enNav, `dir=${dirEn} "${backNav}"`);

    // 5. voucher + save ----------------------------------------------
    await A.page.click('.nav-tab[data-tab="accounts"]'); await sleep(300);
    const before = await A.page.$$eval('#acc-voucher-tbody tr', r => r.length);
    await A.page.fill('#acc-v-no', 'PV-2026-099');
    await A.page.fill('#acc-v-date', '2026-12-01');
    await A.page.fill('#acc-v-payee', 'Browser Test Supplier');
    await A.page.click('#acc-create-voucher-btn'); await sleep(500);
    const after = await A.page.$$eval('#acc-voucher-tbody tr', r => r.length);
    check('Voucher PV-2026-099 is created', after === before + 1 && (await A.page.content()).includes('PV-2026-099'), `rows ${before}->${after}`);
    const tb = await A.page.$eval('#acc-tb-status', e => e.textContent.trim());
    check('Trial balance still balanced', /balanced/i.test(tb) && !/not|unbalanced/i.test(tb), tb);

    await A.page.click('#erp-save-btn'); await sleep(900);
    const keys = (await api('/api/keys')).keys;
    check('Save writes ledger + state to the server data/ folder', keys.includes('muscat_erp_ledger_v1') && keys.includes('muscat_erp_state_v1'), keys.join(','));
    const ledgerRec = await api('/api/data/muscat_erp_ledger_v1');
    check('Server copy of the ledger contains the new voucher', JSON.stringify(ledgerRec.value).includes('PV-2026-099'));

    // 6. reload + brand-new browser sees the same data ---------------
    await A.page.reload(); await A.page.waitForFunction(() => window.__erpBooted === true); await sleep(600);
    await A.page.click('.nav-tab[data-tab="accounts"]'); await sleep(300);
    check('After reload the voucher is still there', (await A.page.content()).includes('PV-2026-099'));

    const C = await newPage();   // separate profile = like opening in another browser
    await boot(C.page);
    await C.page.click('.nav-tab[data-tab="accounts"]'); await sleep(300);
    check('A brand-new browser profile shows the SAME voucher', (await C.page.content()).includes('PV-2026-099'));
    await C.ctx.close();

    // 7. two windows: conflict is detected, nothing is silently overwritten
    const B1 = await newPage(), B2 = await newPage();
    await boot(B1.page); await boot(B2.page);
    for (const [pg, no] of [[B1.page, 'PV-2026-101'], [B2.page, 'PV-2026-102']]) {
      await pg.click('.nav-tab[data-tab="accounts"]'); await sleep(200);
      await pg.fill('#acc-v-no', no); await pg.fill('#acc-v-date', '2026-12-01');
      await pg.click('#acc-create-voucher-btn'); await sleep(300);
    }
    await B1.page.click('#erp-save-btn'); await sleep(900);
    await B2.page.click('#erp-save-btn'); await sleep(1200);
    const chip2 = await chipText(B2.page);
    check('Second window gets a conflict warning', /another window|Reload/i.test(chip2), chip2);
    const led = JSON.stringify((await api('/api/data/muscat_erp_ledger_v1')).value);
    check("First window's data was kept (not overwritten)", led.includes('PV-2026-101') && !led.includes('PV-2026-102'));
    await B1.ctx.close(); await B2.ctx.close();

    // 8. reset takes a backup first ----------------------------------
    const backupsBefore = (await api('/api/backups')).backups.length;
    await A.page.click('.nav-tab[data-tab="setup"]'); await sleep(200);
    await A.page.evaluate(() => { window.__erpBooted = false; });
    await A.page.click('#setup-subnav [data-sec=backup]');
    await A.page.click('#setup-reset-btn');
    await A.page.waitForFunction(() => window.__erpBooted === true, null, { timeout: 15000 }); await sleep(800);
    const backupsAfter = (await api('/api/backups')).backups;
    check('Reset created a safety backup first', backupsAfter.length === backupsBefore + 1, `${backupsBefore}->${backupsAfter.length}`);
    await A.page.click('.nav-tab[data-tab="accounts"]'); await sleep(300);
    check('After reset the test voucher is gone (baseline)', !(await A.page.content()).includes('PV-2026-099'));

    // 9. restore that backup brings the voucher back ------------------
    const name = backupsAfter.find(b => b.name.startsWith('manual-')).name;
    const rr = await api('/api/restore/' + name, { method: 'POST' });
    await A.page.reload(); await A.page.waitForFunction(() => window.__erpBooted === true); await sleep(600);
    await A.page.click('.nav-tab[data-tab="accounts"]'); await sleep(300);
    check('Restoring the backup brings the voucher back', rr.restored >= 1 && (await A.page.content()).includes('PV-2026-099'), JSON.stringify(rr));

    // 10. page errors -------------------------------------------------
    const errs = [...new Set(A.page.errors)];
    const real = errs.filter(e => !/ERR_FAILED|Failed to load resource|net::|THREE|Chart is not|XLSX|Refused to execute script from '[^']*\/lib\//i.test(e));
    check('No unexpected JavaScript errors on the page', real.length === 0, real.slice(0, 5).join(' || '));
    console.log('\n(errors expected here because the 3 libraries are not available offline in this test:)');
    console.log(errs.filter(e => !real.includes(e)).slice(0, 8).join('\n') || '(none)');
    await A.ctx.close();

    // 11. file:// fallback -------------------------------------------
    const F = await newPage();
    await F.page.goto('file://' + path.join(__dirname, '..', 'public', 'index.html'));
    await F.page.waitForFunction(() => window.__erpBooted === true, null, { timeout: 15000 });
    await sleep(500);
    check('Opened as a plain file: starts in browser-only mode with a clear warning', /Browser-only/i.test(await chipText(F.page)), await chipText(F.page));
    await F.ctx.close();
  } catch (e) {
    check('Test run completed without crashing', false, e.stack || e.message);
  } finally {
    await browser.close(); app.server.close();
    const failed = results.filter(r => !r.ok).length;
    console.log(`\n${results.length - failed} of ${results.length} checks passed`);
    fs.writeFileSync(path.join(__dirname, 'browser-check-result.json'), JSON.stringify(results, null, 2));
    process.exit(failed ? 1 : 0);
  }
})();
