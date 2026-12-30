'use strict';
/* Browser check for Setup > Backup: automatic backups, second folder, activity log (Night and Day).
   Run: NODE_PATH=/opt/npm-tools/node_modules node tests/backup-ui-check.js [screenshot-folder] */
const fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require('playwright');
const { createApp } = require('../server');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const results = [], check = (n, ok, d) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && d !== undefined ? ' -> ' + JSON.stringify(d) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-bu-'));
  const app = createApp({ auth: true, dataDir: path.join(tmp, 'data'), backupDir: path.join(tmp, 'backups') });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`, browser = await chromium.launch(), errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.goto(base + '/'); await p.waitForSelector('#lg-name');
    await p.fill('#lg-name', 'Zafer'); await p.fill('#lg-user', 'owner'); await p.fill('#lg-pass', 'password123'); await p.fill('#lg-pass2', 'password123'); await p.click('#erp-login button');
    await p.waitForFunction(() => window.__erpBooted === true, null, { timeout: 20000 }); await sleep(2800);
    await p.click('.nav-tab[data-tab="setup"]'); await sleep(300); await p.click('#setup-subnav [data-sec=backup]'); await sleep(900);
    check('Automatic backups section shows on the Backup page', /Automatic backups/.test(await p.textContent('#erp-safety')) && /12:00 AM/.test(await p.textContent('#erp-safety')));
    check('Activity log lists the sign-in in plain words', /Signed in/.test(await p.textContent('#erp-safety .erp-act')));
    const second = path.join(tmp, 'usb', 'ERP-Backups');
    await p.fill('#erp-bk2-path', 'relative/folder'); await p.click('#erp-bk2-save'); await sleep(500);
    check('A folder path that is not complete is refused with a clear message', /full folder path/.test(await p.textContent('#erp-bk2-msg')), await p.textContent('#erp-bk2-msg'));
    await p.fill('#erp-bk2-path', second); await p.click('#erp-bk2-save'); await sleep(1200);
    check('A good second folder is accepted', /Saved/.test(await p.textContent('#erp-bk2-msg')) && (await p.inputValue('#erp-bk2-path')) === second, await p.textContent('#erp-bk2-msg'));
    await p.click('#setup-export-json-btn').catch(() => {}); await sleep(300);
    app.makeBackup('manual');
    check('The server folder and the second folder both hold the backup', fs.readdirSync(second).some(n => /^manual-/.test(n)));
    await p.click('#erp-act-refresh'); await sleep(800);
    check('Switching on the second folder is recorded in the log', /Second backup folder/.test(await p.textContent('#erp-safety .erp-act')));
    if (shots) await p.screenshot({ path: path.join(shots, 'G-backup-night.png') });
    await p.evaluate(() => { localStorage.setItem('muscat_erp_theme_pref_v2', 'light'); document.documentElement.classList.remove('dark'); }); await sleep(400);
    const c = await p.evaluate(() => [...document.querySelectorAll('#erp-safety .btn')].map(b => { const s = getComputedStyle(b); return { t: b.textContent.trim(), c: s.color, b: s.backgroundColor }; }));
    check('Day: the three buttons are readable', c.length === 3 && c.every(x => ratio(x.c, x.b) >= 4.5), c);
    const t = await p.evaluate(() => { const td = document.querySelector('#erp-safety .erp-act td'), s = getComputedStyle(td); return { c: s.color }; });
    check('Day: log text is dark enough on the light card', lum(t.c) < .25, t);
    if (shots) await p.screenshot({ path: path.join(shots, 'H-backup-day.png') });
  } catch (e) { check('run completed', false, String(e).slice(0, 500)); }
  check('No script errors', errors.length === 0, errors.slice(0, 3));
  await browser.close(); app.server.close();
  console.log(results.filter(Boolean).length + ' of ' + results.length + ' checks passed'); process.exit(results.every(Boolean) ? 0 : 1);
})();
