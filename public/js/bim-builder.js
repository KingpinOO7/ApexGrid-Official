/* bim-builder.js - 2D floor plan -> 3D builder (offline, pure JS canvas vectorizer, no API key). v4.5.3
   Reads a floor-plan image (dark walls on light paper), finds wall rectangles, extrudes them in the 3D viewport.
   Accuracy depends on plan quality. It is NOT a CAD conversion: expect rough walls, not doors/windows. */
(function (root) {
  'use strict';

  // ---------- pure vectorizer (testable in node) ----------
  function otsu(gray) {
    var hist = new Array(256).fill(0), n = gray.length, i;
    for (i = 0; i < n; i++) hist[gray[i]]++;
    var sum = 0; for (i = 0; i < 256; i++) sum += i * hist[i];
    var sB = 0, wB = 0, best = 0, thr = 128;
    for (i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue; var wF = n - wB; if (!wF) break;
      sB += i * hist[i]; var mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > best) { best = v; thr = i; }
    }
    return thr;
  }
  // gray: Uint8Array w*h (0 dark..255 light). Returns { mask, rects:[{x,y,w,h}] in pixels }
  function vectorize(gray, w, h) {
    var thr = otsu(gray), mask = new Uint8Array(w * h), dark = 0, i;
    for (i = 0; i < gray.length; i++) { mask[i] = gray[i] <= thr ? 1 : 0; dark += mask[i]; }
    if (dark > gray.length * 0.5) { for (i = 0; i < mask.length; i++) mask[i] ^= 1; }   // light-on-dark plan: invert
    var open = {}, rects = [], y, x;
    for (y = 0; y <= h; y++) {
      var runs = {};
      if (y < h) {
        x = 0;
        while (x < w) {
          if (mask[y * w + x]) { var s = x; while (x < w && mask[y * w + x]) x++; runs[s + ':' + (x - s)] = 1; } else x++;
        }
      }
      Object.keys(open).forEach(function (k) {            // close rects whose run did not continue
        if (!runs[k]) { rects.push(open[k]); delete open[k]; }
      });
      Object.keys(runs).forEach(function (k) {
        if (open[k]) open[k].h++; else { var p = k.split(':'); open[k] = { x: +p[0], y: y, w: +p[1], h: 1 }; }
      });
    }
    return { mask: mask, rects: rects, thr: thr };
  }
  // pixels -> metres. planWidthM = real width of the plan's drawn extent (wall bounding box).
  function toSpec(rects, planWidthM, opts) {
    opts = opts || {};
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    rects.forEach(function (r) { minX = Math.min(minX, r.x); minY = Math.min(minY, r.y); maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.h); });
    if (!rects.length) return null;
    var bw = maxX - minX, bh = maxY - minY, k = planWidthM / bw, cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, minT = 0.1;
    var walls = rects.map(function (r) {
      return { x: +(((r.x + r.w / 2) - cx) * k).toFixed(3), z: +(((r.y + r.h / 2) - cy) * k).toFixed(3), w: +Math.max(minT, r.w * k).toFixed(3), d: +Math.max(minT, r.h * k).toFixed(3) };
    });
    return {
      floors: Math.max(1, Math.min(40, opts.floors | 0 || 1)), floorH: opts.floorH || 3.2, groundH: opts.groundH || opts.floorH || 3.2,
      footprint: { w: +(bw * k).toFixed(3), d: +(bh * k).toFixed(3), cx: 0, cz: 0 }, walls: walls, cols: [],
      site: { lat: Number(opts.lat) || 23.52062, lng: Number(opts.lng) || 58.50361, name: opts.name || 'Custom building' }
    };
  }
  // rasterize a spec back to a mask (for accuracy measurement): returns {mask,w,h}
  function rasterize(spec, w, h) {
    var k = w / spec.footprint.w, mask = new Uint8Array(w * h);
    spec.walls.forEach(function (r) {
      var x0 = Math.round((r.x - r.w / 2 + spec.footprint.w / 2) * k), x1 = Math.round((r.x + r.w / 2 + spec.footprint.w / 2) * k);
      var y0 = Math.round((r.z - r.d / 2 + spec.footprint.d / 2) * k), y1 = Math.round((r.z + r.d / 2 + spec.footprint.d / 2) * k);
      for (var y = Math.max(0, y0); y < Math.min(h, y1); y++) for (var x = Math.max(0, x0); x < Math.min(w, x1); x++) mask[y * w + x] = 1;
    });
    return mask;
  }
  function iou(a, b) { var i = 0, u = 0; for (var n = 0; n < a.length; n++) { if (a[n] && b[n]) i++; if (a[n] || b[n]) u++; } return u ? i / u : 0; }

  var API = { otsu: otsu, vectorize: vectorize, toSpec: toSpec, rasterize: rasterize, iou: iou };
  root.BimBuilder = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (!root.document) return;

  // ---------- UI ----------
  var KEY = 'apex_custom_model', MAXDIM = 220;
  function $(id) { return root.document.getElementById(id); }
  function toast(m) { try { root.__erpBridge && root.__erpBridge.showToast && root.__erpBridge.showToast(m); } catch (e) { /* ignore */ } }
  function saveSpec(v) { try { if (root.ErpStore) root.ErpStore.set(KEY, v); else localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  function loadSpec() { try { return root.ErpStore ? root.ErpStore.get(KEY) : JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }

  function imageToGray(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onerror = function () { rej(new Error('Cannot read the file.')); };
      fr.onload = function () {
        var img = new Image();
        img.onerror = function () { rej(new Error('This file is not a picture (use PNG or JPG).')); };
        img.onload = function () {
          var sc = Math.min(1, MAXDIM / Math.max(img.width, img.height)), w = Math.max(8, Math.round(img.width * sc)), h = Math.max(8, Math.round(img.height * sc));
          var c = root.document.createElement('canvas'); c.width = w; c.height = h; var g = c.getContext('2d');
          g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
          var d = g.getImageData(0, 0, w, h).data, gray = new Uint8Array(w * h);
          for (var i = 0; i < gray.length; i++) gray[i] = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
          res({ gray: gray, w: w, h: h });
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  function build() {
    var doc = root.document; if ($('bim-builder-modal')) return;
    var m = doc.createElement('div'); m.id = 'bim-builder-modal'; m.className = 'bim-modal'; m.setAttribute('role', 'dialog');
    m.innerHTML = '<div class="bim-dialog"><h2>📐 2D → 3D Builder</h2><div style="font-size:.78rem;color:var(--text-muted)">Upload a floor-plan picture (dark walls on a light page). The builder finds the walls and raises them in 3D. Works offline. Result is a rough model, not a CAD copy.</div>' +
      '<div class="bim-grid"><div><label for="bb-file">Floor plan picture(s) (PNG / JPG). The first picture is used for every floor.</label><input id="bb-file" type="file" accept="image/png,image/jpeg" multiple></div>' +
      '<div><label for="bb-floors">Number of floors</label><input id="bb-floors" type="number" min="1" max="40" value="5"></div>' +
      '<div><label for="bb-fh">Floor height (m)</label><input id="bb-fh" type="number" min="2.4" max="6" step="0.1" value="3.2"></div>' +
      '<div><label for="bb-w">Real width of the plan (m)</label><input id="bb-w" type="number" min="3" max="300" step="0.1" value="21.05"></div>' +
      '<div><label for="bb-lat">Latitude</label><input id="bb-lat" type="number" step="0.00001" value="23.52062"></div>' +
      '<div><label for="bb-lng">Longitude</label><input id="bb-lng" type="number" step="0.00001" value="58.50361"></div></div>' +
      '<canvas id="bb-prev" width="320" height="200" style="max-width:100%;border:1px solid var(--border-hairline);border-radius:8px;background:#fff"></canvas>' +
      '<div id="bb-msg" style="font-size:.8rem;margin:8px 0;min-height:1.2em" aria-live="polite"></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" id="bb-go">Build 3D model</button><button type="button" class="btn" id="bb-revert">Back to default building</button><button type="button" class="btn" id="bb-close">Close</button></div></div>';
    doc.body.appendChild(m);
    var msg = function (t, bad) { var e = $('bb-msg'); e.textContent = t; e.style.color = bad ? '#ef4444' : ''; };
    var last = null;
    $('bb-close').addEventListener('click', function () { m.classList.remove('open'); });
    $('bb-file').addEventListener('change', function () {
      var f = $('bb-file').files && $('bb-file').files[0]; if (!f) return;
      imageToGray(f).then(function (g) {
        var v = vectorize(g.gray, g.w, g.h); last = { g: g, v: v };
        var c = $('bb-prev'), x = c.getContext('2d'); c.width = g.w; c.height = g.h; var im = x.createImageData(g.w, g.h);
        for (var i = 0; i < v.mask.length; i++) { var q = v.mask[i] ? 30 : 255; im.data[i * 4] = q; im.data[i * 4 + 1] = q; im.data[i * 4 + 2] = q; im.data[i * 4 + 3] = 255; }
        x.putImageData(im, 0, 0);
        msg('Found ' + v.rects.length + ' wall pieces. Check the preview: black = walls that will be raised.');
      }).catch(function (e) { last = null; msg(e.message, true); });
    });
    $('bb-go').addEventListener('click', function () {
      if (!last) return msg('Choose a floor-plan picture first.', true);
      if (!root.BIM3D || !root.BIM3D.loadCustom) return msg('The 3D viewer is not ready yet.', true);
      var rects = last.v.rects; if (rects.length > 2500) return msg('The picture is too detailed (' + rects.length + ' pieces). Use a cleaner plan with only walls.', true);
      var spec = toSpec(rects, +$('bb-w').value || 20, { floors: +$('bb-floors').value, floorH: +$('bb-fh').value, lat: +$('bb-lat').value, lng: +$('bb-lng').value, name: 'Custom building' });
      if (!spec) return msg('No walls were found. Use a plan with dark lines on a light page.', true);
      try { root.BIM3D.loadCustom(spec); saveSpec(spec); msg('Done. 3D model built: ' + spec.floors + ' floors, ' + spec.walls.length + ' wall pieces. Saved.'); toast('3D model built from the plan'); } catch (e) { msg('Could not build the model: ' + e.message, true); }
    });
    $('bb-revert').addEventListener('click', function () {
      try { root.BIM3D.loadCustom(null); saveSpec(null); msg('Back to the default building.'); } catch (e) { msg(e.message, true); }
    });
    var open = $('bim-builder-btn'); if (open) open.addEventListener('click', function () { m.classList.add('open'); });
    // re-apply a saved custom model after start-up
    var saved = loadSpec();
    if (saved && saved.walls && saved.footprint) {
      var tries = 0, t = setInterval(function () { tries++; if (root.BIM3D && root.BIM3D.loadCustom && root.__erpBooted) { clearInterval(t); try { root.BIM3D.loadCustom(saved); } catch (e) { /* ignore */ } } else if (tries > 60) clearInterval(t); }, 500);
    }
  }
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', build); else build();
})(typeof window !== 'undefined' ? window : globalThis);
