/* ApexGrid 4.8.0 - chart engine. 24 chart types drawn as plain SVG (works offline, no library).
   data = { labels:[], series:[{name, values:[]}], unit:'%'|'OMR'|'', schedule:[{name,start,end,progress}], links:[{source,target,value}], planned:[] }
   Charts never invent numbers: with no data they say "No data yet". */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.ChartLib = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var W = 720, H = 220, PAL = ['#c8a45a', '#3b82f6', '#22d3ee', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#94a3b8'];
  var TICK = 'var(--chart-tick,#8b93a1)', GRID = 'var(--chart-grid,rgba(140,150,165,.25))', INK = 'var(--text-primary,#e8e6df)';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var num = function (v) { var n = Number(v); return isFinite(n) ? n : 0; };
  var col = function (i) { return PAL[i % PAL.length]; };
  function fmt(v, unit) { v = num(v); if (unit === 'OMR') return v.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }); if (unit === '%') return Math.round(v) + '%'; return Math.abs(v) >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10); }
  function nice(max) { if (max <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(max))), f = max / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
  function T(x, y, t, a, size, bold, fill) { return '<text x="' + (+x).toFixed(1) + '" y="' + (+y).toFixed(1) + '" text-anchor="' + (a || 'middle') + '" style="fill:' + (fill || TICK) + ';font:' + (bold ? '700 ' : '') + (size || 9) + 'px sans-serif">' + esc(t) + '</text>'; }
  function none() { return T(W / 2, H / 2, 'No data yet', 'middle', 13); }
  var has = function (d) { return d && d.series && d.series.length && d.labels && d.labels.length; };
  function box(d) { var big = d.unit === 'OMR' ? 78 : 44; return { l: big, r: 14, t: 14, b: 30, w: W - big - 14, h: H - 44 }; }
  function allVals(d) { var a = []; d.series.forEach(function (s) { s.values.forEach(function (v) { a.push(num(v)); }); }); return a; }
  function axisY(d, B, max) {
    var s = ''; for (var i = 0; i <= 4; i++) { var y = B.t + B.h - B.h * i / 4; s += '<line x1="' + B.l + '" x2="' + (B.l + B.w) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" style="stroke:' + GRID + '"/>' + T(B.l - 5, y + 3, fmt(max * i / 4, d.unit), 'end', 8); }
    return s;
  }
  function axisX(d, B, n, band) {
    var s = '', step = Math.ceil(n / 14);
    d.labels.forEach(function (l, i) { if (i % step) return; var x = band ? B.l + B.w * (i + 0.5) / n : B.l + (n > 1 ? B.w * i / (n - 1) : B.w / 2); s += T(x, H - 12, String(l).slice(0, 9), 'middle', 8); });
    return s;
  }
  var dot = function (x, y, c, tip) { return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3" style="fill:' + c + '" data-tip="1"><title>' + esc(tip) + '</title></circle>'; };
  function legend(d) { if (d.series.length < 2) return ''; return d.series.map(function (s, i) { return '<rect x="' + (W - 14 - (d.series.length - i) * 96) + '" y="2" width="8" height="8" rx="2" style="fill:' + col(i) + '"/>' + T(W - 3 - (d.series.length - i) * 96, 10, String(s.name).slice(0, 14), 'start', 8); }).join(''); }

  var C = {};
  function lineLike(d, fill) {
    var B = box(d), n = d.labels.length, max = nice(Math.max.apply(null, allVals(d).concat([d.unit === '%' ? 100 : 1]))), s = axisY(d, B, max) + axisX(d, B, n, false);
    d.series.forEach(function (se, k) {
      var pts = se.values.map(function (v, i) { return [B.l + (n > 1 ? B.w * i / (n - 1) : B.w / 2), B.t + B.h - B.h * num(v) / max, v, i]; });
      var p = pts.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join('');
      if (fill) s += '<path d="' + p + 'L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (B.t + B.h) + 'L' + pts[0][0].toFixed(1) + ' ' + (B.t + B.h) + 'Z" style="fill:' + col(k) + ';opacity:.18"/>';
      s += '<path d="' + p + '" fill="none" stroke-width="2.2" style="stroke:' + col(k) + '"/>' + pts.map(function (q) { return dot(q[0], q[1], col(k), se.name + ' · ' + d.labels[q[3]] + ': ' + fmt(q[2], d.unit)); }).join('');
    });
    return s + legend(d);
  }
  C.line = function (d) { return lineLike(d, false); };
  C.area = function (d) { return lineLike(d, true); };
  function bars(d, stacked) {
    var B = box(d), n = d.labels.length, k = d.series.length, vals = allVals(d), max;
    if (stacked) { var tot = d.labels.map(function (_, i) { return d.series.reduce(function (a, s) { return a + num(s.values[i]); }, 0); }); max = nice(Math.max.apply(null, tot.concat([1]))); } else max = nice(Math.max.apply(null, vals.concat([d.unit === '%' ? 100 : 1])));
    var s = axisY(d, B, max) + axisX(d, B, n, true), band = B.w / n, bw = Math.min(34, band * 0.72 / (stacked ? 1 : k));
    d.labels.forEach(function (l, i) {
      var base = 0;
      d.series.forEach(function (se, j) {
        var v = num(se.values[i]), h = B.h * v / max, x = B.l + band * i + (band - bw * (stacked ? 1 : k)) / 2 + (stacked ? 0 : bw * j), y = B.t + B.h - h - (stacked ? B.h * base / max : 0);
        s += '<rect class="cl-hit" data-label="' + esc(l) + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0, h).toFixed(1) + '" rx="2" style="fill:' + col(j) + '"><title>' + esc(se.name + ' · ' + l + ': ' + fmt(v, d.unit)) + '</title></rect>';
        base += v;
      });
    });
    return s + legend(d);
  }
  C.bar = function (d) { return bars(d, false); };
  C.stacked = function (d) { return bars(d, true); };
  function arcPath(cx, cy, r0, r1, a0, a1) {
    var p = function (r, a) { return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }, big = a1 - a0 > Math.PI ? 1 : 0, A = p(r1, a0), B2 = p(r1, a1), Cc = p(r0, a1), D = p(r0, a0);
    return 'M' + A[0].toFixed(1) + ' ' + A[1].toFixed(1) + 'A' + r1 + ' ' + r1 + ' 0 ' + big + ' 1 ' + B2[0].toFixed(1) + ' ' + B2[1].toFixed(1) + (r0 ? 'L' + Cc[0].toFixed(1) + ' ' + Cc[1].toFixed(1) + 'A' + r0 + ' ' + r0 + ' 0 ' + big + ' 0 ' + D[0].toFixed(1) + ' ' + D[1].toFixed(1) + 'Z' : 'L' + cx + ' ' + cy + 'Z');
  }
  function pie(d, hole) {
    var v = d.labels.map(function (_, i) { return Math.max(0, num(d.series[0].values[i])); }), tot = v.reduce(function (a, b) { return a + b; }, 0); if (!tot) return none();
    var cx = 170, cy = 112, r = 92, a = -Math.PI / 2, s = '';
    v.forEach(function (x, i) {
      if (!x) return; var a1 = a + 2 * Math.PI * x / tot; if (a1 - a > 6.28) a1 = a + 6.2831;
      s += '<path class="cl-hit" data-label="' + esc(d.labels[i]) + '" d="' + arcPath(cx, cy, hole ? 56 : 0, r, a, a1) + '" style="fill:' + col(i) + '"><title>' + esc(d.labels[i] + ': ' + fmt(x, d.unit) + ' (' + Math.round(100 * x / tot) + '%)') + '</title></path>'; a = a1;
    });
    if (hole) s += T(cx, cy + 4, fmt(tot, d.unit), 'middle', 16, true, INK) + T(cx, cy + 18, 'total', 'middle', 8);
    return s + d.labels.slice(0, 10).map(function (l, i) { return '<rect x="340" y="' + (18 + i * 18) + '" width="9" height="9" rx="2" style="fill:' + col(i) + '"/>' + T(356, 26 + i * 18, String(l).slice(0, 22) + ' · ' + fmt(v[i], d.unit), 'start', 10, false, INK); }).join('');
  }
  C.pie = function (d) { return pie(d, false); };
  C.donut = function (d) { return pie(d, true); };
  C.gauge = function (d) {
    var v = d.series[0].values.map(num), val = d.gauge != null ? num(d.gauge) : v.reduce(function (a, b) { return a + b; }, 0) / v.length, cx = W / 2, cy = 170, p = Math.max(0, Math.min(100, val));
    var a = Math.PI + Math.PI * p / 100;
    return '<path d="' + arcPath(cx, cy, 100, 140, Math.PI, 2 * Math.PI) + '" style="fill:var(--track-bg,rgba(140,150,165,.2))"/><path d="' + arcPath(cx, cy, 100, 140, Math.PI, Math.max(Math.PI + 0.001, a)) + '" style="fill:' + col(p < 40 ? 6 : p < 75 ? 5 : 4) + '"><title>' + Math.round(p) + '%</title></path>' + T(cx, cy - 18, Math.round(p) + '%', 'middle', 34, true, INK) + T(cx, cy + 2, (d.gaugeLabel || d.series[0].name), 'middle', 10) + T(cx - 120, cy + 14, '0', 'middle', 9) + T(cx + 120, cy + 14, '100', 'middle', 9);
  };
  C.ring = function (d) {
    var s = '', cx = 150, cy = 112;
    d.series.slice(0, 5).forEach(function (se, i) {
      var v = se.values.map(num), val = Math.max(0, Math.min(100, v.reduce(function (a, b) { return a + b; }, 0) / v.length)), r = 90 - i * 16, c = 2 * Math.PI * r;
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke-width="10" style="stroke:var(--track-bg,rgba(140,150,165,.2))"/><circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + (c * val / 100).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')" style="stroke:' + col(i) + '"><title>' + esc(se.name) + ': ' + Math.round(val) + '%</title></circle>' + '<rect x="330" y="' + (30 + i * 22) + '" width="9" height="9" rx="2" style="fill:' + col(i) + '"/>' + T(346, 38 + i * 22, se.name + ' · ' + Math.round(val) + '%', 'start', 11, false, INK);
    });
    return s;
  };
  C.scurve = function (d) {
    var n = d.labels.length, B = box(d), cum = d.series.map(function (se) { var t = 0, tot = se.values.reduce(function (a, b) { return a + num(b); }, 0) || 1; return se.values.map(function (v) { t += num(v); return 100 * t / tot; }); });
    var dd = { labels: d.labels, series: d.series.map(function (se, i) { return { name: se.name + ' (cumulative %)', values: cum[i] }; }), unit: '%' };
    var s = lineLike(dd, true);
    if (d.planned && d.planned.length === n) s += '<path d="' + d.planned.map(function (v, i) { return (i ? 'L' : 'M') + (B.l + (n > 1 ? B.w * i / (n - 1) : B.w / 2)).toFixed(1) + ' ' + (B.t + B.h - B.h * num(v) / 100).toFixed(1); }).join('') + '" fill="none" stroke-dasharray="5 4" stroke-width="1.6" style="stroke:' + TICK + '"/>';
    return s;
  };
  C.radar = function (d) {
    var n = d.labels.length, cx = 190, cy = 112, R = 84, max = nice(Math.max.apply(null, allVals(d).concat([d.unit === '%' ? 100 : 1]))), s = '';
    [0.25, 0.5, 0.75, 1].forEach(function (f) { s += '<polygon points="' + d.labels.map(function (_, i) { var a = -Math.PI / 2 + 2 * Math.PI * i / n; return (cx + R * f * Math.cos(a)).toFixed(1) + ',' + (cy + R * f * Math.sin(a)).toFixed(1); }).join(' ') + '" fill="none" style="stroke:' + GRID + '"/>'; });
    d.labels.forEach(function (l, i) { var a = -Math.PI / 2 + 2 * Math.PI * i / n; s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + R * Math.cos(a)).toFixed(1) + '" y2="' + (cy + R * Math.sin(a)).toFixed(1) + '" style="stroke:' + GRID + '"/>' + T(cx + (R + 14) * Math.cos(a), cy + (R + 14) * Math.sin(a) + 3, String(l).slice(0, 10), 'middle', 8); });
    d.series.forEach(function (se, k) { s += '<polygon points="' + se.values.map(function (v, i) { var a = -Math.PI / 2 + 2 * Math.PI * i / n; return (cx + R * num(v) / max * Math.cos(a)).toFixed(1) + ',' + (cy + R * num(v) / max * Math.sin(a)).toFixed(1); }).join(' ') + '" style="fill:' + col(k) + ';fill-opacity:.2;stroke:' + col(k) + ';stroke-width:2"><title>' + esc(se.name) + '</title></polygon>'; });
    return s + d.series.map(function (se, i) { return '<rect x="400" y="' + (30 + i * 20) + '" width="9" height="9" rx="2" style="fill:' + col(i) + '"/>' + T(416, 38 + i * 20, se.name, 'start', 11, false, INK); }).join('');
  };
  C.heatmap = function (d) {
    var n = d.labels.length, k = d.series.length, L = 96, cw = (W - L - 14) / n, ch = Math.min(26, (H - 40) / k), max = Math.max.apply(null, allVals(d).concat([1])), s = '';
    d.series.forEach(function (se, j) {
      s += T(L - 6, 28 + j * ch + ch / 2 + 3, String(se.name).slice(0, 16), 'end', 9);
      se.values.forEach(function (v, i) { var a = Math.max(0.06, num(v) / max); s += '<rect x="' + (L + i * cw + 1).toFixed(1) + '" y="' + (22 + j * ch).toFixed(1) + '" width="' + (cw - 2).toFixed(1) + '" height="' + (ch - 2).toFixed(1) + '" rx="3" style="fill:#c8a45a;fill-opacity:' + a.toFixed(2) + '"><title>' + esc(se.name + ' · ' + d.labels[i] + ': ' + fmt(v, d.unit)) + '</title></rect>'; });
    });
    return s + d.labels.map(function (l, i) { return i % Math.ceil(n / 14) ? '' : T(L + i * cw + cw / 2, 14, String(l).slice(0, 8), 'middle', 8); }).join('');
  };
  C.treemap = function (d) {
    var items = d.labels.map(function (l, i) { return { l: l, v: Math.max(0, num(d.series[0].values[i])) }; }).filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v; });
    if (!items.length) return none();
    var s = '';
    (function split(list, x, y, w, h, depth) {
      if (!list.length) return; if (list.length === 1) { var i = items.indexOf(list[0]); s += '<rect class="cl-hit" data-label="' + esc(list[0].l) + '" x="' + (x + 1).toFixed(1) + '" y="' + (y + 1).toFixed(1) + '" width="' + Math.max(0, w - 2).toFixed(1) + '" height="' + Math.max(0, h - 2).toFixed(1) + '" rx="4" style="fill:' + col(i) + ';fill-opacity:.82"><title>' + esc(list[0].l + ': ' + fmt(list[0].v, d.unit)) + '</title></rect>' + (w > 52 && h > 24 ? T(x + 7, y + 17, String(list[0].l).slice(0, Math.floor(w / 7)), 'start', 10, true, '#101215') : ''); return; }
      var tot = list.reduce(function (a, b) { return a + b.v; }, 0), acc = 0, k = 0; while (k < list.length - 1 && acc + list[k].v < tot / 2) { acc += list[k].v; k++; } if (k === 0) { acc = list[0].v; k = 1; }
      var a = list.slice(0, k), b = list.slice(k), f = acc / tot;
      if (w >= h) { split(a, x, y, w * f, h, depth + 1); split(b, x + w * f, y, w * (1 - f), h, depth + 1); } else { split(a, x, y, w, h * f, depth + 1); split(b, x, y + h * f, w, h * (1 - f), depth + 1); }
    })(items, 8, 8, W - 16, H - 16, 0);
    return s;
  };
  C.scatter = function (d, bubble) {
    var xs = d.series.length > 1 ? d.series[0].values.map(num) : d.labels.map(function (_, i) { return i + 1; }), ys = (d.series.length > 1 ? d.series[1] : d.series[0]).values.map(num), zs = bubble ? (d.series[2] || d.series[0]).values.map(num) : null;
    var B = box(d), mx = nice(Math.max.apply(null, xs.concat([1]))), my = nice(Math.max.apply(null, ys.concat([1]))), mz = zs ? Math.max.apply(null, zs.concat([1])) : 1, s = axisY({ unit: d.unit }, B, my);
    for (var i = 0; i <= 4; i++) s += T(B.l + B.w * i / 4, H - 12, fmt(mx * i / 4, ''), 'middle', 8);
    return s + xs.map(function (x, i) { var r = bubble ? 4 + 16 * Math.sqrt(zs[i] / mz) : 4; return '<circle class="cl-hit" data-label="' + esc(d.labels[i]) + '" cx="' + (B.l + B.w * x / mx).toFixed(1) + '" cy="' + (B.t + B.h - B.h * ys[i] / my).toFixed(1) + '" r="' + r.toFixed(1) + '" style="fill:' + col(i % 8) + ';fill-opacity:.7"><title>' + esc(d.labels[i] + ': ' + fmt(x, '') + ' / ' + fmt(ys[i], d.unit)) + '</title></circle>'; }).join('');
  };
  C.bubble = function (d) { return C.scatter(d, true); };
  C.histogram = function (d) {
    var v = d.series[0].values.map(num), lo = d.unit === '%' ? 0 : Math.min.apply(null, v), hi = d.unit === '%' ? 100 : Math.max.apply(null, v), bins = 10, step = (hi - lo) / bins || 1, cnt = []; for (var i = 0; i < bins; i++) cnt.push(0);
    v.forEach(function (x) { cnt[Math.min(bins - 1, Math.floor((x - lo) / step))]++; });
    return bars({ labels: cnt.map(function (_, i) { return Math.round(lo + i * step) + '-' + Math.round(lo + (i + 1) * step); }), series: [{ name: 'Count of ' + d.labels.length + ' items', values: cnt }], unit: '' }, false);
  };
  C.pareto = function (d) {
    var it = d.labels.map(function (l, i) { return { l: l, v: Math.max(0, num(d.series[0].values[i])) }; }).sort(function (a, b) { return b.v - a.v; }), tot = it.reduce(function (a, b) { return a + b.v; }, 0) || 1, B = box(d), n = it.length, max = nice(it[0] ? it[0].v : 1), acc = 0;
    var s = axisY(d, B, max), band = B.w / n, bw = Math.min(34, band * 0.7), pts = [];
    it.forEach(function (x, i) { var h = B.h * x.v / max, xx = B.l + band * i + (band - bw) / 2; acc += x.v; pts.push([xx + bw / 2, B.t + B.h - B.h * acc / tot, 100 * acc / tot]); s += '<rect class="cl-hit" data-label="' + esc(x.l) + '" x="' + xx.toFixed(1) + '" y="' + (B.t + B.h - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" style="fill:' + col(0) + '"><title>' + esc(x.l + ': ' + fmt(x.v, d.unit)) + '</title></rect>' + (i % Math.ceil(n / 14) ? '' : T(xx + bw / 2, H - 12, String(x.l).slice(0, 9), 'middle', 8)); });
    s += '<line x1="' + B.l + '" x2="' + (B.l + B.w) + '" y1="' + (B.t + B.h * 0.2) + '" y2="' + (B.t + B.h * 0.2) + '" stroke-dasharray="4 4" style="stroke:' + GRID + '"/>' + T(B.l + B.w, B.t + B.h * 0.2 - 3, '80%', 'end', 8);
    return s + '<path d="' + pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('') + '" fill="none" stroke-width="2" style="stroke:' + col(1) + '"/>' + pts.map(function (p) { return dot(p[0], p[1], col(1), 'Cumulative ' + Math.round(p[2]) + '%'); }).join('');
  };
  C.funnel = function (d) {
    var it = d.labels.map(function (l, i) { return { l: l, v: Math.max(0, num(d.series[0].values[i])) }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 8), mx = it[0] ? it[0].v : 0; if (!mx) return none();
    var h = (H - 20) / it.length;
    return it.map(function (x, i) { var w = Math.max(30, (W - 160) * x.v / mx); return '<rect class="cl-hit" data-label="' + esc(x.l) + '" x="' + ((W - w) / 2).toFixed(1) + '" y="' + (10 + i * h + 2).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (h - 4).toFixed(1) + '" rx="3" style="fill:' + col(i) + ';fill-opacity:.85"><title>' + esc(x.l + ': ' + fmt(x.v, d.unit)) + '</title></rect>' + T(W / 2, 10 + i * h + h / 2 + 3, String(x.l).slice(0, 24) + ' · ' + fmt(x.v, d.unit), 'middle', 10, true, '#101215'); }).join('');
  };
  C.waterfall = function (d) {
    var v = d.series[0].values.map(num), run = 0, tops = [], B = box(d), n = v.length + 1, lo = 0, hi = 0;
    v.forEach(function (x) { var a = run; run += x; tops.push([a, run]); lo = Math.min(lo, a, run); hi = Math.max(hi, a, run); });
    var max = nice(Math.max(hi, 1)), s = axisY(d, B, max), band = B.w / n, bw = Math.min(34, band * 0.7), Y = function (x) { return B.t + B.h - B.h * Math.max(0, x) / max; };
    tops.forEach(function (t, i) { var up = t[1] >= t[0], y1 = Y(Math.max(t[0], t[1])), y2 = Y(Math.min(t[0], t[1])); s += '<rect x="' + (B.l + band * i + (band - bw) / 2).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, y2 - y1).toFixed(1) + '" rx="2" style="fill:' + (up ? col(4) : col(6)) + '"><title>' + esc(d.labels[i] + ': ' + (up ? '+' : '') + fmt(t[1] - t[0], d.unit)) + '</title></rect>' + (i % Math.ceil(n / 14) ? '' : T(B.l + band * i + band / 2, H - 12, String(d.labels[i]).slice(0, 9), 'middle', 8)); });
    s += '<rect x="' + (B.l + band * v.length + (band - bw) / 2).toFixed(1) + '" y="' + Y(run).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (B.t + B.h - Y(run)).toFixed(1) + '" rx="2" style="fill:' + col(0) + '"><title>Total: ' + esc(fmt(run, d.unit)) + '</title></rect>' + T(B.l + band * v.length + band / 2, H - 12, 'Total', 'middle', 8);
    return s;
  };
  C.bullet = function (d) {
    var n = d.labels.length, rh = Math.min(26, (H - 20) / n), L = 110, max = nice(Math.max.apply(null, allVals(d).concat([d.unit === '%' ? 100 : 1]))), s = '';
    d.labels.forEach(function (l, i) {
      var y = 10 + i * rh, v = num(d.series[0].values[i]), t = d.series[1] ? num(d.series[1].values[i]) : (d.unit === '%' ? 100 : max), X = function (x) { return L + (W - L - 20) * x / max; };
      s += T(L - 6, y + rh / 2 + 3, String(l).slice(0, 18), 'end', 9) + [0.5, 0.75, 1].map(function (f, k) { return '<rect x="' + L + '" y="' + (y + 3) + '" width="' + ((W - L - 20) * f).toFixed(1) + '" height="' + (rh - 8) + '" style="fill:rgba(140,150,165,' + (0.28 - k * 0.08) + ')"/>'; }).join('') +
        '<rect class="cl-hit" data-label="' + esc(l) + '" x="' + L + '" y="' + (y + 7) + '" width="' + Math.max(0, X(v) - L).toFixed(1) + '" height="' + (rh - 16) + '" style="fill:' + col(1) + '"><title>' + esc(l + ': ' + fmt(v, d.unit)) + '</title></rect><rect x="' + (X(t) - 1.5).toFixed(1) + '" y="' + (y + 2) + '" width="3" height="' + (rh - 6) + '" style="fill:' + col(0) + '"><title>Target ' + esc(fmt(t, d.unit)) + '</title></rect>';
    });
    return s;
  };

  // ---------- date based ----------
  var day = function (s) { var t = Date.parse(s); return isFinite(t) ? t : null; };
  function sched(d) { return (d.schedule || []).map(function (x) { return { n: x.name, a: day(x.start), b: day(x.end), p: num(x.progress) }; }).filter(function (x) { return x.a != null && x.b != null && x.b >= x.a; }); }
  C.gantt = function (d) {
    var it = sched(d).slice(0, 12); if (!it.length) return none();
    var lo = Math.min.apply(null, it.map(function (x) { return x.a; })), hi = Math.max.apply(null, it.map(function (x) { return x.b; })), L = 140, rh = Math.min(20, (H - 34) / it.length), X = function (t) { return L + (W - L - 14) * (t - lo) / ((hi - lo) || 1); }, s = '';
    for (var i = 0; i <= 4; i++) { var t = lo + (hi - lo) * i / 4; s += '<line x1="' + X(t).toFixed(1) + '" x2="' + X(t).toFixed(1) + '" y1="18" y2="' + (H - 14) + '" style="stroke:' + GRID + '"/>' + T(X(t), 12, new Date(t).toISOString().slice(0, 10), 'middle', 8); }
    it.forEach(function (x, i) { var y = 22 + i * rh; s += T(L - 6, y + rh / 2 + 3, String(x.n).slice(0, 22), 'end', 9) + '<rect x="' + X(x.a).toFixed(1) + '" y="' + (y + 2) + '" width="' + Math.max(3, X(x.b) - X(x.a)).toFixed(1) + '" height="' + (rh - 5) + '" rx="3" style="fill:' + col(1) + ';fill-opacity:.35"><title>' + esc(x.n + ' · ' + Math.round(x.p) + '%') + '</title></rect><rect x="' + X(x.a).toFixed(1) + '" y="' + (y + 2) + '" width="' + Math.max(0, (X(x.b) - X(x.a)) * Math.min(100, x.p) / 100).toFixed(1) + '" height="' + (rh - 5) + '" rx="3" style="fill:' + col(0) + '"/>'; });
    var now = Date.now(); if (now > lo && now < hi) s += '<line x1="' + X(now).toFixed(1) + '" x2="' + X(now).toFixed(1) + '" y1="18" y2="' + (H - 14) + '" stroke-dasharray="4 3" style="stroke:' + col(6) + '"/>' + T(X(now), H - 3, 'today', 'middle', 8, true, col(6));
    return s;
  };
  C.timeline = function (d) {
    var it = sched(d).sort(function (x, y) { return x.b - y.b; }).slice(0, 10); if (!it.length) return none();
    var lo = it[0].b, hi = it[it.length - 1].b, X = function (t) { return 40 + (W - 80) * (t - lo) / ((hi - lo) || 1); }, s = '<line x1="30" x2="' + (W - 30) + '" y1="' + (H / 2) + '" y2="' + (H / 2) + '" stroke-width="2" style="stroke:' + GRID + '"/>';
    it.forEach(function (x, i) { var up = i % 2 === 0, y = H / 2 + (up ? -22 : 22); s += '<line x1="' + X(x.b).toFixed(1) + '" x2="' + X(x.b).toFixed(1) + '" y1="' + (H / 2) + '" y2="' + y + '" style="stroke:' + GRID + '"/><circle cx="' + X(x.b).toFixed(1) + '" cy="' + (H / 2) + '" r="5" style="fill:' + (x.p >= 100 ? col(4) : col(0)) + '"><title>' + esc(x.n + ' · ' + new Date(x.b).toISOString().slice(0, 10) + ' · ' + Math.round(x.p) + '%') + '</title></circle>' + T(X(x.b), y + (up ? -22 : 20), String(x.n).slice(0, 18), 'middle', 9, true, INK) + T(X(x.b), y + (up ? -10 : 32), new Date(x.b).toISOString().slice(5, 10), 'middle', 8); });
    return s;
  };
  C.calendar = function (d) {
    var it = sched(d); if (!it.length) return none();
    var lo = Math.min.apply(null, it.map(function (x) { return x.a; })), hi = Math.max.apply(null, it.map(function (x) { return x.b; })), days = Math.min(366, Math.round((hi - lo) / 86400000) + 1), cols = Math.ceil(days / 7), cw = Math.min(14, (W - 40) / cols), s = '', max = 1, cnt = [];
    for (var i = 0; i < days; i++) { var t = lo + i * 86400000, c = it.filter(function (x) { return t >= x.a && t <= x.b; }).length; cnt.push(c); max = Math.max(max, c); }
    cnt.forEach(function (c, i) { s += '<rect x="' + (20 + Math.floor(i / 7) * cw).toFixed(1) + '" y="' + (14 + (i % 7) * 26).toFixed(1) + '" width="' + (cw - 2).toFixed(1) + '" height="22" rx="3" style="fill:#c8a45a;fill-opacity:' + (c ? 0.15 + 0.85 * c / max : 0.05).toFixed(2) + '"><title>' + esc(new Date(lo + i * 86400000).toISOString().slice(0, 10) + ': ' + c + ' active') + '</title></rect>'; });
    return s;
  };

  // ---------- flows ----------
  function nodesOf(links) { var m = {}, order = []; links.forEach(function (l) { [l.source, l.target].forEach(function (n) { if (!(n in m)) { m[n] = { id: n, in: 0, out: 0 }; order.push(n); } }); m[l.source].out += num(l.value); m[l.target].in += num(l.value); }); return { map: m, order: order }; }
  C.sankey = function (d) {
    var links = (d.links || []).filter(function (l) { return num(l.value) > 0; }); if (!links.length) return none();
    var N = nodesOf(links), depth = {}; N.order.forEach(function (n) { depth[n] = 0; });
    for (var k = 0; k < 4; k++) links.forEach(function (l) { depth[l.target] = Math.max(depth[l.target], depth[l.source] + 1); });
    var cols = {}, maxd = 0; N.order.forEach(function (n) { (cols[depth[n]] = cols[depth[n]] || []).push(n); maxd = Math.max(maxd, depth[n]); });
    var pos = {}, tot = Math.max.apply(null, Object.keys(cols).map(function (c) { return cols[c].reduce(function (a, n) { return a + Math.max(N.map[n].in, N.map[n].out); }, 0); })), sc = (H - 30) / (tot * 1.15);
    Object.keys(cols).forEach(function (c) { var y = 12; cols[c].forEach(function (n) { var h = Math.max(6, sc * Math.max(N.map[n].in, N.map[n].out)); pos[n] = { x: 20 + (W - 200) * c / (maxd || 1), y: y, h: h, so: 0, si: 0 }; y += h + 8; }); });
    var s = '', i = 0;
    links.forEach(function (l) { var a = pos[l.source], b = pos[l.target], h = Math.max(1, sc * num(l.value)), y1 = a.y + a.so + h / 2, y2 = b.y + b.si + h / 2, x1 = a.x + 12, x2 = b.x; a.so += h; b.si += h; s += '<path d="M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'C' + ((x1 + x2) / 2).toFixed(1) + ' ' + y1.toFixed(1) + ' ' + ((x1 + x2) / 2).toFixed(1) + ' ' + y2.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '" fill="none" stroke-width="' + h.toFixed(1) + '" style="stroke:' + col(i++) + ';stroke-opacity:.35"><title>' + esc(l.source + ' → ' + l.target + ': ' + fmt(l.value, d.unit)) + '</title></path>'; });
    N.order.forEach(function (n, j) { var p = pos[n]; s += '<rect x="' + p.x.toFixed(1) + '" y="' + p.y.toFixed(1) + '" width="12" height="' + p.h.toFixed(1) + '" rx="2" style="fill:' + col(j) + '"/>' + T(p.x + 18, p.y + Math.min(p.h / 2 + 3, 14), String(n).slice(0, 20), 'start', 9, false, INK); });
    return s;
  };
  C.network = function (d) {
    var links = (d.links || []).filter(function (l) { return num(l.value) > 0; }); if (!links.length) return none();
    var N = nodesOf(links), n = N.order.length, cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.38, P = {}, mx = Math.max.apply(null, links.map(function (l) { return num(l.value); })), s = '';
    N.order.forEach(function (id, i) { var a = 2 * Math.PI * i / n - Math.PI / 2; P[id] = [cx + R * 1.6 * Math.cos(a), cy + R * Math.sin(a)]; });
    links.forEach(function (l) { s += '<line x1="' + P[l.source][0].toFixed(1) + '" y1="' + P[l.source][1].toFixed(1) + '" x2="' + P[l.target][0].toFixed(1) + '" y2="' + P[l.target][1].toFixed(1) + '" stroke-width="' + (1 + 5 * num(l.value) / mx).toFixed(1) + '" style="stroke:' + GRID + '"><title>' + esc(l.source + ' — ' + l.target + ': ' + fmt(l.value, d.unit)) + '</title></line>'; });
    N.order.forEach(function (id, i) { var m = N.map[id]; s += '<circle cx="' + P[id][0].toFixed(1) + '" cy="' + P[id][1].toFixed(1) + '" r="' + (5 + 9 * Math.sqrt((m.in + m.out) / (2 * mx * 3 || 1))).toFixed(1) + '" style="fill:' + col(i) + '"><title>' + esc(id) + '</title></circle>' + T(P[id][0], P[id][1] - 12, String(id).slice(0, 14), 'middle', 9, false, INK); });
    return s;
  };

  var META = {
    line: { name: 'Line', needs: 'category' }, area: { name: 'Area', needs: 'category' }, bar: { name: 'Bar', needs: 'category' }, stacked: { name: 'Stacked bar', needs: 'category' },
    donut: { name: 'Donut', needs: 'category' }, pie: { name: 'Pie', needs: 'category' }, gauge: { name: 'Gauge', needs: 'category' }, ring: { name: 'Progress ring', needs: 'category' },
    scurve: { name: 'S-curve', needs: 'category' }, radar: { name: 'Radar', needs: 'category' }, heatmap: { name: 'Heatmap', needs: 'category' }, treemap: { name: 'Treemap', needs: 'category' },
    scatter: { name: 'Scatter', needs: 'category' }, bubble: { name: 'Bubble', needs: 'category' }, histogram: { name: 'Histogram', needs: 'category' }, pareto: { name: 'Pareto', needs: 'category' },
    funnel: { name: 'Funnel', needs: 'category' }, waterfall: { name: 'Waterfall', needs: 'category' }, bullet: { name: 'Bullet', needs: 'category' },
    gantt: { name: 'Gantt', needs: 'schedule' }, timeline: { name: 'Timeline', needs: 'schedule' }, calendar: { name: 'Calendar heatmap', needs: 'schedule' },
    sankey: { name: 'Sankey', needs: 'flow' }, network: { name: 'Network', needs: 'flow' }
  };
  function render(type, d) {
    var m = META[type]; if (!m) return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="cl-svg">' + none() + '</svg>';
    d = d || {}; var ok = m.needs === 'category' ? has(d) : m.needs === 'schedule' ? sched(d).length : (d.links || []).length;
    var inner = ok ? C[type](d) : none();
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="cl-svg" role="img" aria-label="' + esc(m.name) + ' chart" xmlns="http://www.w3.org/2000/svg">' + inner + '</svg>';
  }
  function toCSV(d) {
    var q = function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; };
    if (d.schedule && d.schedule.length) return ['Name,Start,End,Progress'].concat(d.schedule.map(function (x) { return [x.name, x.start, x.end, x.progress].map(q).join(','); })).join('\n');
    if (d.links && d.links.length) return ['Source,Target,Value'].concat(d.links.map(function (x) { return [x.source, x.target, x.value].map(q).join(','); })).join('\n');
    if (!has(d)) return '';
    return [['Label'].concat(d.series.map(function (s) { return s.name; })).map(q).join(',')].concat(d.labels.map(function (l, i) { return [l].concat(d.series.map(function (s) { return s.values[i]; })).map(q).join(','); })).join('\n');
  }
  return { render: render, types: META, toCSV: toCSV, fmt: fmt, W: W, H: H };
});
