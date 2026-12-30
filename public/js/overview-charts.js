  /* ERP v02.2.0.0 - Overview charts (own SVG, no library): gauge, donut, bars, stacked bars, line, area, radar, finance bar, month grid */
  (function () {
    'use strict';
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
    const pc = v => Math.max(0, Math.min(100, Math.round(num(v))));
    const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
    const cv = i => 'var(' + ['--c-blue', '--c-green', '--c-yellow', '--c-orange', '--c-red', '--c-pink'][i % 6] + ')';
    const fl = k => { const s = String(k || '').toUpperCase(); return s.indexOf('GROUND') === 0 ? 'GF' : s.replace(/FLOOR\s*/, 'F').slice(0, 5); };
    const tx = (x, y, t, a) => '<text x="' + x + '" y="' + y + '" text-anchor="' + (a || 'middle') + '" style="fill:var(--chart-tick);font:9px \'JetBrains Mono\',monospace">' + esc(t) + '</text>';
    const grid = () => [0, 1, 2, 3, 4].map(i => '<line x1="24" x2="292" y1="' + (110 - i * 25) + '" y2="' + (110 - i * 25) + '" style="stroke:var(--chart-grid)"/>' + tx(20, 113 - i * 25, i * 25, 'end')).join('');
    const tile = (t, b, c) => '<div class="ov-tile ' + (c || '') + '"><div class="ov-title">' + esc(t) + '</div>' + b + '</div>';
    let year = new Date().getFullYear();

    function model() {
      const st = window.__erpBridge && window.__erpBridge.getState && window.__erpBridge.getState();
      const d = (st && st.data) || {};
      const s1 = d.stage1Floors || [], s2 = d.stage2Floors || [];
      const o1 = s1.map(f => pc(f.overall)), o2 = s2.map(f => pc(f.overall));
      const prog = [].concat(s1, s2).reduce((a, f) => a.concat((f.tasks || []).map(t => num(t.progress))), []);
      const done = prog.filter(p => p >= 100).length, run = prog.filter(p => p > 0 && p < 100).length;
      const disc = {};
      s2.forEach(f => (f.tasks || []).forEach(t => { const k = String(t.work || '').trim(); if (k) (disc[k] = disc[k] || []).push(num(t.progress)); }));
      let ledger = null;
      try { const L = window.MuscatERP && window.MuscatERP.getLedger(); if (L) { const o = L.overview((window.MuscatERP.getExtras && window.MuscatERP.getExtras().budgetOMR) || 0); ledger = { budget: num(o.budget), spent: num(o.spent), paid: num(o.paid), pending: num(o.pending), retention: num(o.retention), balance: num(o.balance) }; } } catch (e) { ledger = null; }
      return { s1, s2, o1, o2, a1: avg(o1), a2: avg(o2), done, run, todo: prog.length - done - run, total: prog.length, disc, ledger, labels: (s1.length ? s1 : s2).map(f => fl(f.key)) };
    }
    function gauge(p) {
      const L = 251.3, a = 'd="M20 100A80 80 0 0 1 180 100" fill="none" stroke-width="16" stroke-linecap="round"';
      return '<svg viewBox="0 0 200 120"><path ' + a + ' style="stroke:var(--track-bg)"/><path ' + a + ' style="stroke:var(--c-blue)" stroke-dasharray="' + (L * p / 100).toFixed(1) + ' ' + L + '"/><text x="100" y="92" text-anchor="middle" style="fill:var(--text-primary);font:700 26px \'JetBrains Mono\',monospace">' + p + '%</text>' + tx(20, 116, '0') + tx(180, 116, '100') + '</svg>';
    }
    function donut(parts, centre) {
      const R = 42, C = 2 * Math.PI * R, tot = parts.reduce((s, x) => s + x.v, 0) || 1; let off = 0;
      const ring = parts.map(x => { const len = C * x.v / tot; const s = '<circle cx="60" cy="60" r="' + R + '" fill="none" stroke-width="16" style="stroke:' + x.c + '" stroke-dasharray="' + len.toFixed(1) + ' ' + (C - len).toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 60 60)"/>'; off += len; return s; }).join('');
      const leg = parts.map((x, i) => '<rect x="124" y="' + (30 + i * 18) + '" width="9" height="9" rx="2" style="fill:' + x.c + '"/>' + tx(138, 38 + i * 18, x.l + ' ' + x.v, 'start')).join('');
      return '<svg viewBox="0 0 230 120"><circle cx="60" cy="60" r="' + R + '" fill="none" stroke-width="16" style="stroke:var(--track-bg)"/>' + ring + '<text x="60" y="66" text-anchor="middle" style="fill:var(--text-primary);font:700 17px \'JetBrains Mono\',monospace">' + esc(centre) + '</text>' + leg + '</svg>';
    }
    function bars(m) {
      const n = Math.max(m.labels.length, 1), st = 268 / n, bw = Math.min(14, st * .3); let g = grid();
      m.labels.forEach((l, i) => { const x = 24 + i * st + st / 2; [m.o1[i] || 0, m.o2[i] || 0].forEach((v, k) => { g += '<rect x="' + (x - bw + k * bw).toFixed(1) + '" y="' + (110 - v) + '" width="' + (bw - 1).toFixed(1) + '" height="' + v + '" rx="2" style="fill:' + cv(k ? 3 : 0) + '"/>'; }); g += tx(x.toFixed(1), 124, l); });
      return '<svg viewBox="0 0 300 130">' + g + '</svg>';
    }
    function stacked(m) {
      const src = m.s2.length ? m.s2 : m.s1, n = Math.max(src.length, 1), st = 268 / n, bw = Math.min(18, st * .55);
      const rows = src.map(f => { const p = (f.tasks || []).map(t => num(t.progress)); const d = p.filter(v => v >= 100).length, r = p.filter(v => v > 0 && v < 100).length; return [d, r, p.length - d - r]; });
      const mx = Math.max(1, ...rows.map(r => r[0] + r[1] + r[2])); let g = '<line x1="24" x2="292" y1="110" y2="110" style="stroke:var(--chart-grid)"/>';
      rows.forEach((r, i) => { const x = 24 + i * st + st / 2 - bw / 2; let y = 110; r.forEach((v, k) => { const h = 100 * v / mx; y -= h; g += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" style="fill:' + ['var(--c-green)', 'var(--c-yellow)', 'var(--c-red)'][k] + '"/>'; }); g += tx((x + bw / 2).toFixed(1), 124, fl(src[i].key)); });
      return '<svg viewBox="0 0 300 130">' + g + '</svg>';
    }
    function lines(m, area) {
      const n = m.labels.length, st = 268 / Math.max(n - 1, 1), X = i => (n > 1 ? 24 + i * st : 158).toFixed(1); let g = grid();
      const series = area ? [m.o1.map((v, i) => (v + (m.o2[i] || 0)) / 2)] : [m.o1, m.o2];
      series.forEach((s, k) => {
        const c = cv(k ? 3 : 0), p = s.map((v, i) => (i ? 'L' : 'M') + X(i) + ' ' + (110 - v)).join('');
        if (area && s.length) g += '<path d="' + p + 'L' + X(s.length - 1) + ' 110L' + X(0) + ' 110Z" style="fill:' + c + ';opacity:.24"/>';
        if (s.length) g += '<path d="' + p + '" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="stroke:' + c + '"/>';
        s.forEach((v, i) => { g += '<circle cx="' + X(i) + '" cy="' + (110 - v) + '" r="2.8" style="fill:' + c + '"/>'; });
      });
      m.labels.forEach((l, i) => { g += tx(X(i), 124, l); });
      return '<svg viewBox="0 0 300 130">' + g + '</svg>';
    }
    function radar(m) {
      let ax = Object.keys(m.disc).slice(0, 6).map(k => [k, avg(m.disc[k])]);
      if (ax.length < 3) ax = m.labels.slice(0, 6).map((l, i) => [l, m.o2[i] || 0]);
      while (ax.length < 3) ax.push(['-', 0]);
      const n = ax.length, cx = 110, cy = 66, R = 44, pt = (i, r) => (cx + r * Math.sin(2 * Math.PI * i / n)).toFixed(1) + ',' + (cy - r * Math.cos(2 * Math.PI * i / n)).toFixed(1);
      let g = [25, 50, 75, 100].map(l => '<polygon points="' + ax.map((_, i) => pt(i, R * l / 100)).join(' ') + '" fill="none" style="stroke:var(--chart-grid)"/>').join('');
      g += ax.map((_, i) => '<line x1="' + cx + '" y1="' + cy + '" x2="' + pt(i, R).split(',').join('" y2="') + '" style="stroke:var(--chart-grid)"/>').join('');
      g += '<polygon points="' + ax.map((a, i) => pt(i, R * pc(a[1]) / 100)).join(' ') + '" stroke-width="2" style="fill:var(--c-pink);fill-opacity:.30;stroke:var(--c-pink)"/>';
      g += ax.map((a, i) => { const p = pt(i, R + 11).split(','); return tx(p[0], (Number(p[1]) + 3).toFixed(1), String(a[0]).slice(0, 9)); }).join('');
      return '<svg viewBox="0 0 220 132">' + g + '</svg>';
    }
    function finance(l) {
      if (!l) return '<div class="ov-empty">Accounts not loaded</div>';
      const tot = Math.max(l.budget, l.spent, 1), seg = [[l.paid, 'var(--c-green)', 'Paid'], [l.pending, 'var(--c-yellow)', 'Pending'], [l.retention, 'var(--c-orange)', 'Retention'], [Math.max(0, l.budget - l.spent), 'var(--track-bg)', 'Left']];
      let x = 8, g = '';
      seg.forEach(s => { const w = 284 * s[0] / tot; g += '<rect x="' + x.toFixed(1) + '" y="18" width="' + w.toFixed(1) + '" height="22" rx="4" style="fill:' + s[1] + '"/>'; x += w; });
      g += seg.map((s, i) => '<rect x="' + (8 + i * 72) + '" y="62" width="9" height="9" rx="2" style="fill:' + s[1] + '"/>' + tx(21 + i * 72, 70, s[2] + ' ' + Math.round(s[0] / 1000) + 'k', 'start')).join('');
      return '<svg viewBox="0 0 300 84">' + g + tx(8, 12, 'Budget ' + Math.round(l.budget / 1000) + 'k OMR', 'start') + '</svg>';
    }
    function monthGrid() {
      const now = new Date(), b = now.getFullYear(), M = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
      return '<div class="ov-years">' + [b - 1, b, b + 1, b + 2].map(y => '<button type="button" class="ov-year' + (y === year ? ' on' : '') + '" data-y="' + y + '">' + y + '</button>').join('') + '</div><div class="ov-months">' + M.map((n, i) => '<div class="ov-month' + (year === b && i === now.getMonth() ? ' on' : '') + '">' + n + '</div>').join('') + '</div>';
    }
    let last = '';
    function render(force) {
      const host = document.getElementById('erp-overview'); if (!host) return;
      const m = model(), sig = JSON.stringify([m.o1, m.o2, m.done, m.run, m.todo, m.ledger, year]);
      if (!force && sig === last) return; last = sig;
      const all = pc((m.a1 + m.a2) / 2), L = m.ledger;
      const kpi = (t, v, s, c) => '<div class="ov-tile ov-kpi"><div class="ov-kv" style="color:' + c + '">' + esc(v) + '</div><div class="ov-title">' + esc(t) + '</div><div class="ov-sub">' + esc(s) + '</div></div>';
      const page = (n, b) => '<div class="ck-page" data-page="' + n + '">' + b + '</div>';
      host.innerHTML =
        page('overview', tile('Completion Gauge', gauge(all)) +
          tile('Task Status', donut([{ v: m.done, l: 'Done', c: 'var(--c-green)' }, { v: m.run, l: 'Active', c: 'var(--c-yellow)' }, { v: m.todo, l: 'To do', c: 'var(--c-red)' }], String(m.total))) +
          tile('Floor Progress (Bars)', bars(m)) +
          tile('Tasks by Floor (Stacked)', stacked(m))) +
        page('trends', tile('Stage Trend (Line)', lines(m, false)) + tile('Overall Trend (Area)', lines(m, true)) + tile('Disciplines (Radar)', radar(m)) + tile('Budget (Stacked Bar)', finance(L))) +
        page('calendar', '<div class="ov-kpis">' + kpi('Completion', all + '%', 'Stage 1 + 2', 'var(--c-blue)') + kpi('Stage 1 Civil', pc(m.a1) + '%', m.s1.length + ' floors', 'var(--c-green)') + kpi('Stage 2 Finishing', pc(m.a2) + '%', m.s2.length + ' floors', 'var(--c-orange)') + kpi('Budget left', L ? Math.round(L.balance / 1000) + 'k' : '-', 'OMR', 'var(--c-yellow)') + '</div>' + tile('Month Grid', monthGrid()));
    }
    const host = document.getElementById('erp-overview');
    if (host) host.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('.ov-year'); if (b) { year = Number(b.getAttribute('data-y')) || year; render(true); } });
    window.ERPViz = { render: render, model: model };
    try { render(true); } catch (e) { console.error('[ERPViz]', e); }
    setInterval(() => { try { render(false); } catch (e) { console.error('[ERPViz]', e); } }, 1000);
  })();
