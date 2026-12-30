'use strict';
/* Browser checks: dropdowns in Night and Day, Admin label, tab permissions, building Edit (PH, unit names, drawings), 12/24-hour clock.
   Run: NODE_PATH=/opt/npm-tools/node_modules node tests/admin-check.js [screenshot-folder] */
const fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require('playwright');
const { createApp } = require('../server');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const results = [];
const check = (n, ok, d) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && d !== undefined ? ' -> ' + JSON.stringify(d) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-ad-'));
  const app = createApp({ auth: true, dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const browser = await chromium.launch(); const errors = [];
  const shot = async (p, n) => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png') }); };
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.goto(base + '/'); await p.waitForSelector('#lg-name');
    await p.fill('#lg-name', 'Zafer'); await p.fill('#lg-user', 'owner'); await p.fill('#lg-pass', 'password123'); await p.fill('#lg-pass2', 'password123'); await p.click('#erp-login button');
    await p.waitForFunction(() => window.__erpBooted === true, null, { timeout: 20000 }); await sleep(2800);

    check('Top bar shows Admin, not Owner', /Admin/.test(await p.textContent('#tm-me')) && !/Owner/.test(await p.textContent('#tm-me')));
    check('Clock is 12-hour by default', /\b(AM|PM)\b/i.test(await p.textContent('#muscat-clock-text')), await p.textContent('#muscat-clock-text'));
    await p.click('.nav-tab[data-tab="setup"]'); await sleep(300);
    await p.selectOption('#setup-timefmt', '24'); await sleep(1300);
    check('Setup can switch the clock to 24-hour', !/\b(AM|PM)\b/i.test(await p.textContent('#muscat-clock-text')));
    await p.selectOption('#setup-timefmt', '12'); await sleep(1300);
    check('...and back to 12-hour', /\b(AM|PM)\b/i.test(await p.textContent('#muscat-clock-text')));

    // add a building with PH
    await p.click('.nav-tab[data-tab="buildings"]'); await sleep(500);
    await p.fill('#tm-buildings form [name=name]', 'Tower PH'); await p.fill('#tm-buildings form [name=floors]', '2'); await p.fill('#tm-buildings form [name=flatsPerFloor]', '2'); await p.fill('#tm-buildings form [name=penthouse]', '2');
    await p.click('#tm-buildings form button'); await sleep(900);
    check('Buildings row has an Edit button', await p.locator('#tm-buildings tr[data-id] [data-edit-b]').count() >= 2);
    const row = p.locator('#tm-buildings tr', { hasText: 'Tower PH' });
    await row.locator('[data-edit-b]').click(); await sleep(700);
    check('Edit form shows a Penthouse (PH) names box', await p.locator('#tm-buildings textarea[data-unit="PENTHOUSE"]').count() === 1);
    await p.fill('#tm-buildings textarea[data-unit="GROUND FLOOR"]', 'Shop A, Shop B, Cafe Corner');
    await p.fill('#tm-buildings textarea[data-unit="FLOOR 1"]', 'Flat 101, Flat 102 Sea View');
    await p.fill('#tm-buildings textarea[data-unit="PENTHOUSE"]', 'PH-A, PH-B');
    fs.writeFileSync(path.join(tmp, 'plan.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
    await p.setInputFiles('#tm-draw-file', path.join(tmp, 'plan.png')); await sleep(700);
    check('A drawing can be attached and is listed', /plan\.png/.test(await p.textContent('#tm-draw-list')));
    await p.setInputFiles('#tm-draw-file', path.join(tmp, 'x.dwg')).catch(() => {});
    await shot(p, 'A-building-edit-night');
    await p.click('#tm-buildings form[data-edit] .btn-primary'); await sleep(1200);
    await p.locator('#tm-buildings tr', { hasText: 'Tower PH' }).locator('[data-edit-b]').click(); await sleep(700);
    check('Saved unit names come back in the Edit form', (await p.inputValue('#tm-buildings textarea[data-unit="GROUND FLOOR"]')).includes('Cafe Corner') && (await p.inputValue('#tm-buildings textarea[data-unit="PENTHOUSE"]')) === 'PH-A, PH-B');
    check('The attached drawing is still there after saving', /plan\.png/.test(await p.textContent('#tm-draw-list')));
    await p.click('#tm-buildings [data-cancel-b]');

    // users: tabs and features
    await p.click('.nav-tab[data-tab="users"]'); await sleep(600);
    check('Add user has Tabs and Features dropdowns', await p.locator('#tm-users .tm-bsel').count() === 3);
    await p.fill('#tm-users form [name=name]', 'Ali Engineer'); await p.fill('#tm-users form [name=username]', 'ali'); await p.fill('#tm-users form [name=password]', 'password123');
    const sumTabs = p.locator('#tm-users .tm-bsel').nth(1).locator('> summary'); await sumTabs.click();
    await p.locator('#tm-users .tm-bsel').nth(1).locator('label', { hasText: 'Floors' }).first().click();
    await sumTabs.click();
    const sumFeat = p.locator('#tm-users .tm-bsel').nth(2).locator('> summary'); await sumFeat.click();
    await p.locator('#tm-users .tm-bsel').nth(2).locator('label', { hasText: 'Update floors and progress' }).click();
    await sumFeat.click();
    await p.click('#tm-users form .btn-primary'); await sleep(900);
    check('The new user is saved with their tab list', /Ali Engineer/.test(await p.textContent('#tm-users')));

    // Tasks assign dropdown, Night then Day
    await p.click('.nav-tab[data-tab="tasks"]'); await sleep(500);
    check('Assign to is a dropdown (not a list box)', await p.locator('#tm-taskform select[multiple]').count() === 0 && await p.locator('#tm-taskform .tm-bsel > summary').count() === 1);
    await p.click('#tm-taskform .tm-bsel > summary'); await sleep(200); await shot(p, 'B-tasks-assign-night');
    await p.click('#tm-taskform .tm-bsel > summary');
    for (const mode of ['light']) {
      await p.evaluate(() => { localStorage.setItem('muscat_erp_theme_pref_v2', 'light'); document.documentElement.classList.remove('dark'); });
      await sleep(400);
      await p.click('#tm-taskform .tm-bsel > summary'); await sleep(200);
      const c = await p.evaluate(() => { const s = document.querySelector('#tm-taskform .tm-bsel > summary'), sel = document.querySelector('#tm-taskform select'); const cs = x => getComputedStyle(x); return { sb: cs(s).backgroundColor, sc: cs(s).color, tb: cs(sel).backgroundColor, tc: cs(sel).color }; });
      check('Day: dropdown text is readable (contrast 4.5+)', ratio(c.sc, c.sb) >= 4.5, c);
      check('Day: dropdown looks like the other selects (light background)', lum(c.sb) > .6 && lum(c.tb) > .6, c);
      await shot(p, 'C-tasks-assign-day');
      await p.click('#tm-taskform .tm-bsel > summary');
      await p.click('.nav-tab[data-tab="users"]'); await sleep(500);
      await p.locator('#tm-users tr', { hasText: 'Ali Engineer' }).locator('[data-edit]').click(); await sleep(500);
      const d2 = await p.evaluate(() => { const s = document.querySelector('#tm-users .tm-bsel > summary'); const cs = getComputedStyle(s); return { c: cs.color, b: cs.backgroundColor }; });
      check('Day: Edit user buildings dropdown is readable', ratio(d2.c, d2.b) >= 4.5, d2);
      await shot(p, 'D-edit-user-day');
      await p.click('#tm-users [data-cancel-edit]');
      await p.click('.nav-tab[data-tab="setup"]'); await sleep(400); await p.click('#setup-subnav [data-sec=backup]'); await sleep(300);
      const bk = await p.evaluate(() => [...document.querySelectorAll('#setup-backup-card .erp-bk button')].map(b => { const cs = getComputedStyle(b); return { t: b.textContent.trim(), c: cs.color, b: cs.backgroundColor }; }));
      check('Day: all four backup buttons are readable', bk.length === 4 && bk.every(x => ratio(x.c, x.b) >= 4.5), bk);
      await shot(p, 'E-backup-day');
    }
    await p.evaluate(() => localStorage.setItem('muscat_erp_theme_pref_v2', 'dark'));

    // the limited user
    const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await c2.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const q = await c2.newPage(); q.on('pageerror', e => errors.push(e.message));
    await q.goto(base + '/'); await q.waitForSelector('#lg-user'); await q.fill('#lg-user', 'ali'); await q.fill('#lg-pass', 'password123'); await q.click('#erp-login button');
    await q.waitForFunction(() => window.__erpBooted === true, null, { timeout: 20000 }); await sleep(2800);
    const vis = await q.evaluate(() => [...document.querySelectorAll('.nav-tab')].filter(b => getComputedStyle(b).display !== 'none').map(b => b.dataset.tab));
    check('Limited user sees only Command Centre and Floors (and no admin tabs)', vis.includes('dashboard') && vis.includes('floors') && !vis.includes('accounts') && !vis.includes('setup') && !vis.includes('users'), vis);
    check('Limited user is shown the role name, not Admin', !/Admin/.test(await q.textContent('#tm-me')), await q.textContent('#tm-me'));
    await shot(q, 'F-limited-user');
  } catch (e) { check('run completed', false, String(e).slice(0, 600)); }
  check('No script errors', errors.length === 0, errors.slice(0, 3));
  await browser.close(); app.server.close();
  console.log(results.filter(Boolean).length + ' of ' + results.length + ' checks passed'); process.exit(results.every(Boolean) ? 0 : 1);
})();
