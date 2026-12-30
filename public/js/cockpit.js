/* cockpit.js - v3.0.0 one-screen dashboard. Every figure comes from the saved project data. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
  const pc = v => Math.max(0, Math.min(100, Math.round(num(v))));
  const avg = a => a.length ? a.reduce((x, y) => x + num(y), 0) / a.length : 0;
  const state = () => window.__erpBridge.getState();
  const extras = () => (window.MuscatERP && window.MuscatERP.getExtras && window.MuscatERP.getExtras()) || {};
  const short = k => String(k).toUpperCase().startsWith('GROUND') ? 'GF' : String(k).toUpperCase().replace(/FLOOR\s*/, 'F').slice(0, 5);
  const row = (label, value, pct) => '<div class="ck-row"><span title="' + esc(label) + '">' + esc(label) + '</span><b>' + esc(value) + '</b>' + (pct === undefined ? '' : '<div class="ck-bar"><i style="width:' + pc(pct) + '%"></i></div>') + '</div>';
  const set = (id, html) => { const el = $(id); const t = el && (el.querySelector(':scope > .ck-body') || el); if (t) t.innerHTML = html; };
  const COLORS = ['var(--c-blue)', 'var(--c-green)', 'var(--c-yellow)', 'var(--c-orange)', 'var(--c-red)', 'var(--c-pink)'];

  function floors() {
    const d = state().data, s1 = d.stage1Floors || [], s2 = d.stage2Floors || [];
    const keys = [...new Set(s1.concat(s2).map(f => f.key))];
    return keys.map(k => {
      const a = s1.find(f => f.key === k), b = s2.find(f => f.key === k);
      return { key: k, s1: a ? pc(a.overall) : 0, s2: b ? pc(b.overall) : 0, all: pc(a && b ? (num(a.overall) + num(b.overall)) / 2 : (a || b).overall) };
    });
  }
  const works = list => { const m = {}; (list || []).forEach(f => (f.tasks || []).forEach(t => { (m[t.work] = m[t.work] || []).push(num(t.progress)); })); return m; };

  // ---------- small SVG charts ----------
  const txt = (x, y, t, a, size, strong) => '<text x="' + x + '" y="' + y + '" text-anchor="' + (a || 'middle') + '" style="fill:' + (strong ? 'var(--text-primary)' : 'var(--chart-tick)') + ';font:' + (strong ? '700 ' : '') + (size || 9) + 'px \'JetBrains Mono\',monospace">' + esc(t) + '</text>';
  function ring(parts, total, big, small) {
    const C = 2 * Math.PI * 40; let off = 0;
    const arcs = parts.map(p => { const len = total ? C * p.v / total : 0; const s = '<circle cx="50" cy="50" r="40" fill="none" stroke-width="11" style="stroke:' + p.c + '" stroke-dasharray="' + len.toFixed(1) + ' ' + (C - len).toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 50 50)"/>'; off += len; return s; }).join('');
    return '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke-width="11" style="stroke:var(--track-bg)"/>' + arcs + txt(50, 53, big, 'middle', 19, true) + txt(50, 66, small, 'middle', 7) + '</svg>';
  }
  function frame(max) { return [0, .5, 1].map(f => '<line x1="26" x2="294" y1="' + (98 - 88 * f) + '" y2="' + (98 - 88 * f) + '" style="stroke:var(--chart-grid)"/>' + txt(22, 101 - 88 * f, Math.round(max * f), 'end', 8)).join(''); }
  function areaChart(values, labels) {
    const n = values.length; if (!n) return '<div class="ck-note">No floor data</div>';
    const X = i => (n > 1 ? 30 + i * 260 / (n - 1) : 160).toFixed(1), Y = v => (98 - .88 * pc(v)).toFixed(1);
    const p = values.map((v, i) => (i ? 'L' : 'M') + X(i) + ' ' + Y(v)).join('');
    return '<svg viewBox="0 0 300 112">' + frame(100) + '<path d="' + p + 'L' + X(n - 1) + ' 98L' + X(0) + ' 98Z" style="fill:var(--c-blue);opacity:.2"/><path d="' + p + '" fill="none" stroke-width="2.2" style="stroke:var(--c-blue)"/>' + values.map((v, i) => '<circle cx="' + X(i) + '" cy="' + Y(v) + '" r="2.6" style="fill:var(--c-blue)"><title>' + esc(labels[i]) + ': ' + pc(v) + '%</title></circle>' + txt(X(i), 109, labels[i], 'middle', 8)).join('') + '</svg>';
  }
  function floorBars(list, sel) {
    const n = Math.max(list.length, 1), st = 268 / n, w = Math.min(20, st * .6);
    return '<svg viewBox="0 0 300 112">' + frame(100) + list.map((f, i) => { const x = 26 + i * st + (st - w) / 2; return '<g class="ck-click" data-floor="' + esc(f.key) + '"><rect x="' + x.toFixed(1) + '" y="10" width="' + w.toFixed(1) + '" height="88" style="fill:transparent"/><rect x="' + x.toFixed(1) + '" y="' + (98 - .88 * f.all).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (.88 * f.all).toFixed(1) + '" rx="2" style="fill:' + (f.key === sel ? 'var(--c-orange)' : 'var(--c-blue)') + '"><title>' + esc(f.key) + ': ' + f.all + '%</title></rect>' + txt((x + w / 2).toFixed(1), 109, short(f.key), 'middle', 8) + '</g>'; }).join('') + '</svg>';
  }
  // planned = straight line from start date to target date; actual = one recorded point per day
  function progressChart(history, start, end) {
    const pts = Object.keys(history).sort().map(d => [Date.parse(d), history[d].all]);
    let a = Date.parse(start), b = Date.parse(end);
    if (!(b > a)) return '<div class="ck-note">Add start and target dates in Data Manager to see Planned vs Actual.</div>';
    const X = t => (30 + 260 * Math.max(0, Math.min(1, (t - a) / (b - a)))).toFixed(1), Y = v => (98 - .88 * pc(v)).toFixed(1);
    const month = t => new Date(t).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    return '<svg viewBox="0 0 300 112">' + frame(100) + '<line x1="30" y1="98" x2="290" y2="10" stroke-dasharray="5 4" stroke-width="1.6" style="stroke:var(--chart-tick)"/>' +
      (pts.length > 1 ? '<path d="' + pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]) + ' ' + Y(p[1])).join('') + '" fill="none" stroke-width="2.4" style="stroke:var(--c-blue)"/>' : '') +
      pts.map(p => '<circle cx="' + X(p[0]) + '" cy="' + Y(p[1]) + '" r="3" style="fill:var(--c-blue)"/>').join('') +
      txt(30, 109, month(a), 'start', 8) + txt(160, 109, month((a + b) / 2), 'middle', 8) + txt(290, 109, month(b), 'end', 8) + '</svg>';
  }

  function readHistory() { try { return JSON.parse(window.ErpKV.getItem('erp_progress_history') || '{}') || {}; } catch (e) { return {}; } }
  function record(all, s1, s2) {
    const h = readHistory(), day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' });
    if (!h[day] || h[day].all !== all || h[day].s1 !== s1 || h[day].s2 !== s2) { h[day] = { all, s1, s2 }; window.ErpKV.setItem('erp_progress_history', JSON.stringify(h)); }
    return h;
  }
  const isoDate = s => { const m = /^(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{2,4})$/.exec(String(s || '').trim()); if (!m) return /^\d{4}-\d\d-\d\d$/.test(s) ? s : ''; const i = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[2].toLowerCase()); if (i < 0) return ''; return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + String(i + 1).padStart(2, '0') + '-' + m[1].padStart(2, '0'); };

  let last = '';
  function render(force) {
    if (!window.__erpBridge || !$('cockpit')) return;
    const st = state(), d = st.data, ex = extras(), pd = d.projectDetails || {};
    let company = {}; try { company = JSON.parse(window.ErpKV.getItem('erp_company') || '{}') || {}; } catch (e) { company = {}; }
    let vouchers = []; try { vouchers = window.MuscatERP.getLedger().vouchers; } catch (e) { vouchers = []; }
    const sig = JSON.stringify([d.stage1Floors, d.stage2Floors, d.flatTracker, d.flatReport, d.milestones, pd, ex.workforce, st.selectedFloorKey, vouchers.map(v => v.status + v.gross), company]);
    if (!force && sig === last) return; last = sig;
    const fl = floors(), s1 = pc(avg((d.stage1Floors || []).map(f => f.overall))), s2 = pc(avg((d.stage2Floors || []).map(f => f.overall)));
    const all = pc((d.stage1Floors || []).length && (d.stage2Floors || []).length ? (s1 + s2) / 2 : s1 || s2);
    const labels = fl.map(f => short(f.key));

    // header
    const c = ex.coords || {};
    $('project-sub').textContent = ''; // B 4.8.0: header shows ApexGrid only
    const mark = document.querySelector('.brand-mark');
    if (mark && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(company.logo || '')) mark.innerHTML = '<img alt="Company logo" src="' + company.logo + '">';

    // project details (top left)
    $('ck-project-info').innerHTML = [['Project', pd.projectName], ['Plot', pd.plotNo], ['Location', pd.location], ['Client', pd.ownerClient], ['Site manager', pd.siteManager], ['Consultant', pd.consultant]].map(r => '<span>' + r[0] + '</span><b title="' + esc(r[1] || '') + '">' + esc(r[1] || '—') + '</b>').join('');

    // flats of the selected floor
    const key = st.selectedFloorKey, same = v => String(v || '').toUpperCase().replace(/\s+/g, ' ').trim() === String(key).toUpperCase();
    const rep = (d.flatReport || []).filter(r => same(r.floor));
    const sel = fl.find(f => f.key === key);
    $('ck-flats').querySelector('.ck-h span').textContent = short(key) + ' · ' + rep.length + ' Flats';
    $('ck-flats-pct').textContent = sel ? sel.all + '%' : '';
    set('ck-flats', rep.length ? rep.slice(0, 4).map(r => { const t = (d.flatTracker || []).filter(x => same(x.floor) && x.flat === r.flat), run = t.find(x => x.progress > 0 && x.progress < 100); return row(r.flat + ' · ' + (run ? run.work : (pc(r.overall) >= 100 ? 'Complete' : 'Idle')), pc(r.overall) + '%', r.overall); }).join('') + (rep.length > 4 ? '<div class="ck-note">+' + (rep.length - 4) + ' more in Data Manager</div>' : '') : '<div class="ck-note">No flat records for this floor.</div>');

    // timeline and phases
    const ph = {}; (d.milestones || []).forEach(m => { (ph[m.phase || 'Milestones'] = ph[m.phase || 'Milestones'] || []).push(num(m.progress)); });
    const w2 = works(d.stage2Floors), mep = [].concat(...Object.keys(w2).filter(k => /electric|plumb/i.test(k)).map(k => w2[k]));
    const phases = Object.keys(ph).slice(0, 2).map(k => [k, avg(ph[k])]).concat([['Structure - Stage 1', s1]], mep.length ? [['MEP (electric & plumbing)', avg(mep)]] : [], [['Finishing - Stage 2', s2]]);
    set('ck-phases', phases.map(p => row(p[0], pc(p[1]) + '%', p[1])).join(''));

    // ongoing work
    const allWork = Object.assign({}, works(d.stage1Floors), w2);
    const going = Object.keys(allWork).map(k => ({ k, v: avg(allWork[k]), run: allWork[k].filter(v => v > 0 && v < 100).length })).filter(x => x.v > 0 && x.v < 100).sort((a, b) => b.run - a.run || b.v - a.v);
    set('ck-ongoing', going.length ? going.slice(0, 4).map(x => row(x.k, pc(x.v) + '%', x.v)).join('') : '<div class="ck-note">No work in progress.</div>');

    // workforce and contractors
    const wf = ex.workforce || [], tot = wf.reduce((a, w) => a + num(w.active), 0);
    $('ck-wf-total').textContent = tot + ' today';
    set('ck-workforce', ring(wf.map((w, i) => ({ v: num(w.active), c: COLORS[i % 6] })), tot, tot, 'ACTIVE') + '<div class="ck-legend">' + wf.slice(0, 6).map((w, i) => '<div class="ck-row"><span title="' + esc(w.type) + '"><i class="ck-dot" style="background:' + COLORS[i % 6] + '"></i>' + esc(w.trade) + '</span><b>' + num(w.active) + '</b></div>').join('') + '</div>');
    set('ck-contractors', wf.slice(0, 5).map(w => row(w.trade + ' · ' + w.type, num(w.active) + ' · ' + (w.output || '—'))).join('') || '<div class="ck-note">Add workforce in Data Manager.</div>');

    // 3D building ring
    $('ck-ring').innerHTML = ring([{ v: all, c: 'var(--c-blue)' }], 100, all + '%', 'BUILDING');

    // progress page
    const hist = record(all, s1, s2);
    const byMonth = {}; vouchers.filter(v => v.status !== 'VOID').forEach(v => { const m = String(v.date).slice(0, 7); byMonth[m] = (byMonth[m] || 0) + num(v.gross) / 1000; }); // gross is stored in baisa; the note shows OMR
    const spend = Object.keys(byMonth).sort().slice(-6);
    const head = (t, v) => '<div class="ck-h"><span>' + esc(t) + '</span><b>' + esc(v) + '</b></div>';
    $('ck-c-overall').innerHTML = head('Overall · actual vs planned (dashed)', all + '%') + progressChart(hist, isoDate(pd.projectStartDate), isoDate(pd.targetCompletion));
    $('ck-c-s1').innerHTML = head('Stage 1 - Civil by floor', s1 + '%') + areaChart(fl.map(f => f.s1), labels);
    $('ck-c-floors').innerHTML = head('Floor-wise', sel ? short(key) + ' ' + sel.all + '%' : '') + floorBars(fl, key) + '<div class="ck-note mono">Vouchers OMR: ' + (spend.length ? spend.map(m => m.slice(5) + '/' + m.slice(2, 4) + ' ' + (byMonth[m]).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })).join(' · ') : 'none') + '</div>';
    $('ck-c-s2').innerHTML = head('Stage 2 - Finishing by floor', s2 + '%') + areaChart(fl.map(f => f.s2), labels);
  }

  // ---------- fit to any monitor: the layout is drawn at >= 1366x740 and zoomed to the window ----------
  function fit() {
    const ck = $('cockpit'), root = document.documentElement;
    const on = $('tab-dashboard').classList.contains('active') && window.innerWidth > 760;
    root.classList.toggle('dash-fixed', on);
    if (!on) { ck.style.cssText = ''; return; }
    window.scrollTo(0, 0);
    const shell = document.querySelector('.app-shell');
    const w = shell.clientWidth, h = window.innerHeight - shell.getBoundingClientRect().top;
    if (w <= 0 || h <= 0) return;
    const s = Math.min(w / 1280, h / 790, 2.4);
    ck.style.zoom = s; ck.style.width = (w / s) + 'px'; ck.style.height = (h / s) + 'px';
    window.dispatchEvent(new CustomEvent('erp-fit'));
    requestAnimationFrame(() => { const t = $('three-container'); if (t && window.__erpRenderAll) window.__erpRenderAll(); });
  }
  let timer = null;
  const later = () => { clearTimeout(timer); timer = setTimeout(fit, 80); };

  $('cockpit').addEventListener('click', e => {
    const tab = e.target.closest('[data-deck]');
    if (tab) { document.querySelector('.ck-deck').dataset.show = tab.dataset.deck; document.querySelectorAll('[data-deck]').forEach(b => b.classList.toggle('active', b === tab)); if (window.__erpRenderAll) window.__erpRenderAll(); return; }
    const f = e.target.closest('[data-floor]');
    if (f) { const st = state(); st.selectedFloorKey = f.getAttribute('data-floor'); st.three.selectedLevelKey = st.selectedFloorKey; window.__erpRenderAll(); render(true); }
  });
  window.addEventListener('resize', later);
  document.querySelectorAll('.nav-tab').forEach(b => b.addEventListener('click', later));
  new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['dir'] });
  if (window.ResizeObserver) new ResizeObserver(later).observe(document.querySelector('.topbar'));

  window.ERPCockpit = { render, fit };
  const safe = f => { try { render(f); } catch (e) { console.error('[cockpit]', e); } };
  setTimeout(() => { fit(); safe(true); }, 0);
  setInterval(() => safe(false), 700);
})();
