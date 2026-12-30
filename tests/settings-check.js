'use strict';
/* Browser checks for plan steps 1.x (tooltips, save badge, auto-save). Run: node tests/settings-check.js */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { createApp } = require('../server');
const results = [];
const check = (name, ok, d) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (!ok && d !== undefined ? ' -> ' + JSON.stringify(d) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-sc-'));
  const app = createApp({ auth: true, dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(base + '/');
    await p.waitForSelector('#lg-name');
    await p.fill('#lg-name', 'Owner'); await p.fill('#lg-user', 'owner'); await p.fill('#lg-pass', 'password123'); await p.fill('#lg-pass2', 'password123');
    await p.click('#erp-login button');
    await p.waitForFunction(() => window.__erpBooted === true, null, { timeout: 20000 });
    await sleep(2800);   // let the boot-up finish

    // ---- 1.1 tooltips ----
    const tab = p.locator('.nav-tab[data-tab="accounts"]');
    check('Menu icons have no slow native title', await p.evaluate(() => [...document.querySelectorAll('.nav-tab')].every(b => !b.hasAttribute('title'))));
    await tab.hover(); await sleep(150);
    const tip = await p.evaluate(() => { const t = document.getElementById('erp-tip'); if (!t || t.hidden) return null; const r = t.getBoundingClientRect(), b = document.querySelector('.nav-tab[data-tab="accounts"]').getBoundingClientRect(); return { text: t.textContent, right: r.right, bLeft: b.left, inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; });
    check('Hover shows the menu name', tip && tip.text === 'Accounts', tip);
    check('Tooltip opens left of the right-hand rail and stays on screen', tip && tip.right <= tip.bLeft && tip.inView, tip);
    await p.keyboard.press('Escape'); await sleep(80);
    check('Escape hides the tooltip', await p.evaluate(() => document.getElementById('erp-tip').hidden));
    await p.mouse.move(5, 5); await sleep(80);
    await p.evaluate(() => document.querySelector('.nav-tab[data-tab="floors"]').focus());
    await p.keyboard.press('Tab'); await sleep(150);
    const kb = await p.evaluate(() => { const t = document.getElementById('erp-tip'); return t.hidden ? null : t.textContent; });
    check('Keyboard focus shows the name', kb === 'Stages', kb);
    const sc = await p.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight }));
    check('Tooltips add no scrollbar', sc.x <= 0 && sc.y <= 0, sc);

    // ---- 1.2 save badge ----
    const badge = async () => p.evaluate(() => ({ text: document.getElementById('erp-save-status').textContent, btn: document.getElementById('erp-save-btn').textContent, title: document.getElementById('erp-save-btn').title }));
    let b = await badge();
    check('Save button shows Auto-save on', /Auto-save on/.test(b.text), b);
    check('Save button has no clock', !/\d{1,2}:\d{2}/.test(b.btn), b);
    await p.click('#erp-save-btn'); await sleep(400);
    b = await badge();
    check('After Save: no clock in the button, a tick, time only in hover text', !/\d{1,2}:\d{2}/.test(b.btn) && /✓/.test(b.text) && /Last saved \d{1,2}:\d{2}:\d{2}( [AP]M)?/.test(b.title), b);

    // ---- 1.3 auto-save ----
    await p.click('.nav-tab[data-tab="datasheet"]'); await sleep(300);   // any tab, then go to Setup
    await p.click('.nav-tab[data-tab="setup"]'); await sleep(500);
    const saved = () => p.evaluate(() => window.ErpKV.getItem('muscat_erp_state_v1') || '');
    check('Auto-save switch is on by default', await p.isChecked('#setup-autosave'));
    await p.fill('#setup-proj', 'Tower Alpha'); await sleep(2700);
    check('Auto-save on: edit is stored without clicking Save', (await saved()).includes('Tower Alpha'));
    await p.fill('#setup-proj', 'Tower Beta'); await sleep(2700);
    await p.reload(); await p.waitForFunction(() => window.__erpBooted === true, null, { timeout: 20000 }); await sleep(900);
    await p.click('.nav-tab[data-tab="setup"]'); await sleep(500);
    check('Edit survives a reload with no Save click', (await p.inputValue('#setup-proj')) === 'Tower Beta', await p.inputValue('#setup-proj'));

    await p.uncheck('#setup-autosave'); await sleep(200);
    b = await badge();
    check('Switch off: badge says Auto-save off', /Auto-save off/.test(b.text), b);
    await p.fill('#setup-proj', 'Tower Gamma'); await sleep(2700);
    check('Auto-save off: edit is NOT stored by itself', !(await saved()).includes('Tower Gamma'));
    await p.click('#erp-save-btn'); await sleep(400);
    check('Auto-save off: Save button still saves', (await saved()).includes('Tower Gamma'));
    await p.reload(); await p.waitForFunction(() => window.__erpBooted === true, null, { timeout: 20000 }); await sleep(900);
    await p.click('.nav-tab[data-tab="setup"]'); await sleep(500);
    check('The switch setting survives a reload', !(await p.isChecked('#setup-autosave')));
    await p.check('#setup-autosave');


    // ---- 1.4 buildings dropdown, Sign out button, Backup page, failure states ----
    check('A visible Sign out button is in the top bar', await p.isVisible('#tm-logout'));
    await p.click('.nav-tab[data-tab="buildings"]'); await sleep(500);
    await p.fill('#tm-buildings input[name="name"]', 'Tower B');
    await p.click('#tm-buildings form button'); await sleep(900);
    await p.click('.nav-tab[data-tab="users"]'); await sleep(700);
    const dd = await p.evaluate(() => { const d = document.querySelector('#tm-users .tm-bsel'); return d ? { summary: d.querySelector('summary').textContent, boxes: d.querySelectorAll('input[type=checkbox]').length, multiSelect: !!document.querySelector('#tm-users select[multiple]') } : null; });
    check('Add user: buildings is a dropdown with checkboxes (All + each building), no old list box', dd && dd.boxes === 3 && !dd.multiSelect, dd);
    await p.click('#tm-users .tm-bsel > summary'); await p.check('#tm-users .tm-bsel input[value="*"]');
    check('Choosing "All buildings" shows it in the dropdown', (await p.textContent('#tm-users .tm-bsel > summary')).trim() === 'All buildings');
    await p.fill('#tm-users input[name="name"]', 'Site Eng'); await p.fill('#tm-users input[name="username"]', 'siteeng'); await p.fill('#tm-users input[name="password"]', 'password123');
    await p.click('#tm-users form button.btn-primary'); await sleep(900);
    check('A user saved with All buildings keeps it', (await p.textContent('#tm-users table')).includes('All buildings'));
    await p.click('#tm-users tr:has-text("siteeng") [data-edit]'); await sleep(500);
    await p.click('#tm-users .tm-bsel > summary');
    await p.check('#tm-users .tm-bsel input[value="b2"]'); await sleep(100);
    const one = (await p.textContent('#tm-users .tm-bsel > summary')).trim();
    check('Choosing one building replaces All buildings', one !== 'All buildings' && one !== 'Choose buildings', one);
    await p.click('#tm-users form button.btn-primary'); await sleep(900);
    const row = await p.textContent('#tm-users tr:has-text("siteeng")');
    check('A user saved with one building keeps only that building', /Tower B/.test(row) && !/All buildings/.test(row), row);
    // Backup page
    await p.click('.nav-tab[data-tab="setup"]'); await sleep(500);
    check('Old backup block is gone from General', await p.evaluate(() => { const c = document.getElementById('setup-backup-card'); return c.hidden; }));
    await p.click('#setup-subnav [data-sec="backup"]'); await sleep(200);
    const bk = await p.evaluate(() => ({ card: !document.getElementById('setup-backup-card').hidden, labels: [...document.querySelectorAll('#setup-backup-card .erp-bk .btn')].map(b => b.textContent.trim()), others: [...document.querySelectorAll('#tab-setup > div > .glass-card')].filter(c => c.id !== 'setup-backup-card').every(c => c.hidden) }));
    check('Backup page shows the 4 plain-word buttons', bk.card && bk.others && bk.labels.join('|') === 'Back up now|Restore a backup|Export accounts (CSV)|Reset to starting data', bk);
    await p.click('#setup-subnav [data-sec="general"]');
    // server unreachable -> clear messages, not blank pages, not a false tick
    await ctx.route('**/api/buildings', r => r.abort());
    await p.click('.nav-tab[data-tab="dashboard"]'); await sleep(200);
    await p.click('.nav-tab[data-tab="buildings"]'); await sleep(700);
    check('Buildings page with the server down shows an error and Retry (not blank)', await p.isVisible('#tm-buildings .tm-fail [data-retry]'));
    await ctx.unroute('**/api/buildings');
    await p.click('#tm-buildings [data-retry]'); await sleep(700);
    check('Retry brings the Buildings list back', (await p.textContent('#tm-buildings')).includes('Tower B'));
    await p.click('.nav-tab[data-tab="setup"]'); await sleep(400);
    await ctx.route('**/api/state/**', r => r.abort()); await ctx.route('**/api/kv/**', r => r.abort()); await ctx.route('**/api/data/**', r => r.abort());
    await p.fill('#setup-proj', 'Tower Offline'); await sleep(3200);
    const failed = await p.evaluate(() => ({ text: document.getElementById('erp-save-status').textContent, tick: !!document.querySelector('#erp-save-status .tick') }));
    check('Server down: the Save button says Save failed and shows no tick', /Save failed/.test(failed.text) && !failed.tick, failed);
    await ctx.unroute('**/api/state/**'); await ctx.unroute('**/api/kv/**'); await ctx.unroute('**/api/data/**');
    await p.fill('#setup-proj', 'Tower Back Online'); await p.click('#erp-save-btn'); await sleep(1500);
    const rec = await p.evaluate(() => document.getElementById('erp-save-status').textContent);
    check('Server back: the button returns to Auto-save on with a tick', /Auto-save on/.test(rec) && /✓/.test(rec), rec);
    // ---- Arabic ----
    await p.click('#erp-rtl-btn'); await sleep(700);
    const ar = await p.evaluate(() => ({ badge: document.getElementById('erp-save-status').textContent, label: document.querySelector('.nav-tab[data-tab="accounts"]').getAttribute('aria-label') }));
    check('Arabic: save badge is translated', /الحفظ التلقائي/.test(ar.badge), ar);
    await p.locator('.nav-tab[data-tab="accounts"]').hover(); await sleep(150);
    const arTip = await p.evaluate(() => { const t = document.getElementById('erp-tip'); return t.hidden ? null : t.textContent; });
    check('Arabic: tooltip shows the Arabic label', arTip === ar.label && arTip !== 'Accounts', { arTip, ar });
    await p.click('#erp-rtl-btn'); await sleep(300);
    check('No script errors', errors.length === 0, errors);
  } catch (e) { check('Unexpected failure: ' + e.message, false); }
  await browser.close(); app.server.close();
  const pass = results.filter(Boolean).length;
  console.log(`${pass} of ${results.length} checks passed`);
  process.exit(pass === results.length ? 0 : 1);
})();
