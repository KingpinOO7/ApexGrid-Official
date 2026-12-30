'use strict';
/* Browser check for sign-in, buildings, tasks and users. Run: node tests/team-browser-check.js [screenshotDir] */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { createApp } = require('../server');
const shots = process.argv[2];
const results = [];
const check = (name, ok, d) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (!ok && d !== undefined ? ' -> ' + JSON.stringify(d) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-tb-'));
  const app = createApp({ auth: true, dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  async function open() {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept(d.type() === 'prompt' ? 'checked on site' : undefined));
    await page.goto(base + '/');
    return page;
  }
  const booted = async p => { await p.waitForFunction(() => window.__erpBooted === true, null, { timeout: 20000 }); await sleep(900); };
  const login = async (p, u) => { await p.fill('#lg-user', u); await p.fill('#lg-pass', 'password123'); await p.click('#erp-login button'); await p.waitForSelector('#tm-building', { state: 'attached', timeout: 20000 }); await booted(p); };
  const tab = async (p, t) => { await p.click(`.nav-tab[data-tab="${t}"]`); await sleep(700); };
  const ver = k => (app.readKey(k) || {}).version || 0;
  const noScroll = p => p.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight }));
  try {
    const A = await open();
    await A.waitForSelector('#lg-name');
    await A.fill('#lg-name', 'Project Owner'); await A.fill('#lg-user', 'owner'); await A.fill('#lg-pass', 'password123'); await A.fill('#lg-pass2', 'password123');
    await A.click('#erp-login button');
    await A.waitForSelector('#tm-building', { state: 'attached', timeout: 20000 }); await booted(A);
    check('Owner account created and app opens', true);
    await A.evaluate(() => window.MuscatERP.saveAll(true)); await sleep(600);
    const b1Before = app.readKey('muscat_erp_state_v1').value;

    await tab(A, 'buildings');
    const f = '#tm-buildings form';
    await A.fill(f + ' [name=name]', 'Al Khuwair Plaza'); await A.fill(f + ' [name=location]', 'Al Khuwair'); await A.fill(f + ' [name=floors]', '3'); await A.fill(f + ' [name=flatsPerFloor]', '2'); await A.fill(f + ' [name=shops]', '4');
    await A.click(f + ' .btn-primary'); await sleep(1200);
    check('New building listed', await A.locator('#tm-buildings tr[data-id=b2]').count() === 1);
    await A.click('#tm-buildings tr[data-id=b2] [data-open]'); await sleep(1500); await booted(A);
    const s = await A.evaluate(() => { const d = window.__erpBridge.getState().data; return { id: window.ERPBuilding, name: d.projectDetails.projectName, floors: d.stage1Floors.length, any: d.stage1Floors.concat(d.stage2Floors).some(f => f.overall > 0), codes: window.MuscatERP.MUSCAT_DATA.floors.map(f => f.code), vouchers: window.MuscatERP.getLedger().vouchers }; });
    check('Switched to new building with blank data', s.id === 'b2' && s.name === 'Al Khuwair Plaza' && s.floors === 4 && !s.any, s);
    check('Floor list rebuilt for this building', s.codes.join() === 'G-F,1-F,2-F,3-F', s.codes);
    check('New building has empty accounts', !s.vouchers || Object.keys(s.vouchers).length === 0, s.vouchers);
    const tabs = await A.$$eval('.nav-tab', e => e.map(x => x.dataset.tab));
    for (const t of tabs) await tab(A, t);
    check('All tabs open in the new building without script errors', errors.length === 0, errors);

    // edit b2, confirm b1 untouched
    await A.evaluate(() => { const d = window.__erpBridge.getState().data; d.stage1Floors[1].tasks[0].progress = 100; d.stage1Floors[1].tasks[0].status = 'Completed'; d.stage1Floors[1].overall = 20; window.__erpBridge.refreshFromEdit(); window.MuscatERP.saveAll(true); });
    await sleep(900);
    check('Edit saved in building 2', app.readKey('b2__muscat_erp_state_v1').value.includes('"progress":100'));
    check('Building 1 data unchanged', app.readKey('muscat_erp_state_v1').value === b1Before);

    await tab(A, 'users');
    const u = '#tm-users form';
    for (const [name, user, role] of [['Sara Engineer', 'sara', 'Site Engineer'], ['Ali Store', 'ali', 'Storekeeper'], ['Vera View', 'vera', 'Viewer']]) {
      await A.fill(u + ' [name=name]', name); await A.fill(u + ' [name=username]', user); await A.fill(u + ' [name=password]', 'password123'); await A.selectOption(u + ' [name=role]', role); await A.click(u + ' .tm-bsel > summary'); await A.check(u + ' .tm-bsel input[value="b2"]');
      await A.click(u + ' .btn-primary'); await sleep(900);
    }
    check('Three users added', await A.locator('#tm-users tr[data-id]').count() === 4);

    await tab(A, 'tasks');
    const t = '#tm-taskform';
    await A.click(t + ' .tm-bsel > summary');
    for (const box of await A.$$(t + ' .tm-bsel-list label')) { if (/Ali|Vera/.test(await box.textContent())) await box.click(); }
    await A.fill(t + ' [name=title]', 'Receive cement delivery <b>x</b>'); await A.fill(t + ' [name=due]', '2026-01-01'); await A.fill(t + ' [name=location]', 'Floor 1');
    await A.click(t + ' .btn-primary'); await sleep(900);
    check('Task assigned to two users, shown overdue, text not run as HTML', await A.locator('#tm-list tbody tr').count() === 1 && await A.locator('#tm-list .tm-late').count() === 1 && await A.locator('#tm-list tbody b b').count() === 0);
    if (shots) await A.screenshot({ path: path.join(shots, 'tasks.png') });

    const B = await open(); await B.waitForSelector('#lg-user'); await login(B, 'ali');
    const bi = await B.evaluate(() => ({ b: window.ERPBuilding, opts: document.querySelectorAll('#tm-building option').length, users: !!document.querySelector('.nav-tab[data-tab=users]'), role: window.MuscatERP.getExtras().role, badge: document.querySelector('.nav-tab[data-tab=tasks]').dataset.badge }));
    check('Storekeeper sees only assigned building, no Users tab, own role, task badge', bi.b === 'b2' && bi.opts === 1 && !bi.users && bi.role === 'Storekeeper' && bi.badge === '1', bi);
    await tab(B, 'tasks');
    check('Assignee has no create form', await B.locator('#tm-taskform').count() === 0);
    await B.selectOption('#tm-list [data-status]', 'In Progress'); await sleep(900);
    await B.click('#tm-list [data-note]'); await sleep(900);
    check('Assignee updates status and adds a note', /checked on site/.test(await B.textContent('#tm-list')) && await B.inputValue('#tm-list [data-status]') === 'In Progress');

    const C = await open(); await C.waitForSelector('#lg-user'); await login(C, 'vera');
    const before = ver('b2__muscat_erp_state_v1') + ver('b2__erp_changelog') + ver('b2__erp_progress_history');
    await C.evaluate(() => { window.__erpBridge.getState().data.stage1Floors[2].overall = 99; window.MuscatERP.saveAll(true); }); await sleep(900);
    check('Viewer cannot change data', ver('b2__muscat_erp_state_v1') + ver('b2__erp_changelog') + ver('b2__erp_progress_history') === before);

    // several people open at once must not overwrite each other
    await A.reload(); await booted(A); await A.evaluate(() => window.MuscatERP.saveAll(true)); await sleep(900);
    const v0 = ver('b2__muscat_erp_state_v1');
    const D = await open(); await D.waitForSelector('#lg-user'); await login(D, 'sara');
    await D.evaluate(() => window.MuscatERP.saveAll(true)); await A.evaluate(() => window.MuscatERP.saveAll(true)); await sleep(900);
    check('Idle open screens do not rewrite data', ver('b2__muscat_erp_state_v1') === v0, [v0, ver('b2__muscat_erp_state_v1')]);
    await D.evaluate(() => { const d = window.__erpBridge.getState().data; d.stage1Floors[3].overall = 40; window.__erpBridge.refreshFromEdit(); window.MuscatERP.saveAll(true); }); await sleep(900);
    await A.waitForSelector('#tm-updated', { timeout: 25000 }).then(() => check('Other screen is told to reload after a change', true), () => check('Other screen is told to reload after a change', false));

    for (const [w, h] of [[1280, 720], [1366, 768], [1920, 1080], [2560, 1440]]) {
      await A.setViewportSize({ width: w, height: h }); await tab(A, 'dashboard');
      const n = await noScroll(A);
      const head = await A.evaluate(() => [...document.querySelectorAll('#tm-building, #tm-me, .nav-tab')].filter(e => { const r = e.getBoundingClientRect(); return !r.width || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(e => e.id || e.dataset.tab));
      check(`Dashboard fits ${w}x${h} when signed in`, n.x <= 0 && n.y <= 0 && !head.length, { n, head });
      if (shots && w === 1920) { await A.click('#tm-updated').catch(() => {}); await sleep(1500); await booted(A); await A.screenshot({ path: path.join(shots, 'dashboard.png') }); }
    }
    if (shots) { await tab(A, 'buildings'); await A.screenshot({ path: path.join(shots, 'buildings.png') }); }
    await A.click('#tm-me'); await A.click('#tm-account [data-out]'); await A.waitForSelector('#lg-user', { timeout: 15000 });
    check('Sign out returns to the sign-in screen', true);
    check('No script errors in the whole run', errors.length === 0, errors);
  } catch (e) { check('run completed', false, e.message); console.log(errors); }
  await browser.close(); app.server.close();
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  process.exit(results.every(Boolean) ? 0 : 1);
})();
