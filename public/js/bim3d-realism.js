/* ApexGrid 4.7.0 - 3D realism layer.
   1) The PROJECT building gets real detail: plaster texture, slab-edge fascia, window frames with a cross bar,
      stone sills and lintels, balconies with glass rails on the typical floors, reflective glass, and a dark site pad with a gold outline.
   2) The NEIGHBOURS are drawn as quiet grey context buildings, so the project building is clearly the subject.
   Everything is added to the same level groups, so floor isolation, separation, layers and progress modes keep working.
   Any error here is swallowed: the 3D view must never break because of decoration. */
(function (root) {
  'use strict';
  var T3 = function () { return root.THREE; };
  var cache = {};

  function noiseTexture(key, base, speckle, repeatX, repeatY) {
    if (cache[key]) return cache[key];
    var THREE = T3(), c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    var s = 12345; function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var i = 0; i < 3200; i++) { g.fillStyle = 'rgba(' + speckle + ',' + (0.03 + r() * 0.07).toFixed(3) + ')'; g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 2); }
    for (var j = 0; j < 36; j++) { g.fillStyle = 'rgba(' + speckle + ',0.035)'; g.fillRect(0, r() * 256, 256, 1 + r() * 2); }
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeatX || 2, repeatY || 2);
    if (THREE.sRGBEncoding && 'encoding' in t) t.encoding = THREE.sRGBEncoding;
    cache[key] = t; return t;
  }
  function std(color, rough, metal, extra) { var THREE = T3(); return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: rough, metalness: metal || 0 }, extra || {})); }
  function shared() {
    if (cache.mats) return cache.mats;
    cache.mats = {
      fascia: std(0xd8d3c8, 0.86, 0.02, { map: noiseTexture('conc', '#ffffff', '90,90,90', 3, 1) }),
      frame: std(0x262b33, 0.42, 0.65),
      stone: std(0xe6e0d2, 0.8, 0.02),
      rail: std(0xaab4bd, 0.3, 0.8),
      rglass: new (T3()).MeshPhysicalMaterial({ color: 0xa9d2ea, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.32, side: (T3()).DoubleSide }),
      balc: std(0xcfcabd, 0.88, 0.02),
      pad: std(0x3b3d41, 0.96, 0.02),
      outline: new (T3()).MeshBasicMaterial({ color: 0xd1a33f })
    };
    return cache.mats;
  }
  function box(w, h, d, mat, x, y, z, parent) {
    var THREE = T3(), m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true; parent.add(m); return m;
  }

  function dressLevel(rec, M) {
    var THREE = T3();
    if (rec.wallMat && !rec.wallMat.userData.dressed) { rec.wallMat.map = noiseTexture('plaster', '#f6f3ec', '120,110,95', 4, 2); rec.wallMat.roughness = 0.9; rec.wallMat.userData.dressed = true; rec.wallMat.needsUpdate = true; }
    // slab edge fascia (shows with the slab)
    var slab = rec.grp.slab.children.filter(function (c) { return c.geometry && c.geometry.type === 'BoxGeometry' && c.geometry.parameters && c.geometry.parameters.width > 6; })[0];
    if (slab) {
      var p = slab.geometry.parameters, fx = slab.position.x, fz = slab.position.z, fy = p.height / 2, fh = 0.46, fd = 0.16;
      box(p.width + fd, fh, fd, M.fascia, fx, fy, fz + p.depth / 2 + fd / 2 - 0.02, rec.grp.slab);
      box(p.width + fd, fh, fd, M.fascia, fx, fy, fz - p.depth / 2 - fd / 2 + 0.02, rec.grp.slab);
      box(fd, fh, p.depth, M.fascia, fx + p.width / 2 + fd / 2 - 0.02, fy, fz, rec.grp.slab);
      box(fd, fh, p.depth, M.fascia, fx - p.width / 2 - fd / 2 + 0.02, fy, fz, rec.grp.slab);
    }
    // windows: frame cross-bar, stone sill, lintel; balconies on the street side of typical floors
    var wins = rec.grp.openings.children.filter(function (c) { return c.userData && c.userData.info && c.userData.info.elType === 'Window' && c.geometry && c.geometry.parameters; });
    wins.forEach(function (w) {
      var gp = w.geometry.parameters, fr = new THREE.Group(); fr.position.copy(w.position); fr.rotation.y = w.rotation.y;
      box(0.05, gp.height, 0.07, M.frame, 0, 0, 0.0, fr);                       // centre mullion
      box(gp.width, 0.05, 0.07, M.frame, 0, gp.height * 0.12, 0.0, fr);        // transom
      box(0.06, gp.height + 0.06, 0.09, M.frame, -gp.width / 2, 0, 0, fr); box(0.06, gp.height + 0.06, 0.09, M.frame, gp.width / 2, 0, 0, fr);
      box(gp.width + 0.06, 0.06, 0.09, M.frame, 0, gp.height / 2, 0, fr); box(gp.width + 0.06, 0.06, 0.09, M.frame, 0, -gp.height / 2, 0, fr);
      box(gp.width + 0.3, 0.07, 0.3, M.stone, 0, -gp.height / 2 - 0.06, 0.08, fr);   // sill
      box(gp.width + 0.24, 0.1, 0.16, M.stone, 0, gp.height / 2 + 0.07, 0.04, fr);   // lintel
      rec.grp.openings.add(fr); rec.meshes.push(fr);
    });
    if (rec.type === 'typ' && rec.index > 0 && wins.length) {
      var front = wins.filter(function (w) { return Math.abs(w.rotation.y) < 0.01 && w.position.z > 0 && Math.abs(w.position.z) > Math.abs(w.position.x); });
      front.forEach(function (w) {
        var gp = w.geometry.parameters, bw = gp.width + 0.7, z = w.position.z + 0.62, bg = new THREE.Group(); bg.position.set(w.position.x, 0, z);
        box(bw, 0.16, 1.16, M.balc, 0, 0.0, 0, bg);
        box(bw, 1.0, 0.03, M.rglass, 0, 0.58, 0.55, bg);
        box(bw, 0.04, 0.06, M.rail, 0, 1.1, 0.55, bg);
        box(0.03, 1.0, 1.1, M.rglass, -bw / 2 + 0.02, 0.58, 0, bg); box(0.03, 1.0, 1.1, M.rglass, bw / 2 - 0.02, 0.58, 0, bg);
        rec.grp.extras.add(bg);
      });
    }
  }

  function dress(t, recs, mats) {
    try {
      var THREE = T3(); if (!THREE || !recs || !recs.length) return;
      var M = shared();
      if (mats && mats.glass) { mats.glass.color.setHex(0x6f9fc4); mats.glass.opacity = 0.5; mats.glass.metalness = 0.55; mats.glass.roughness = 0.04; mats.glass.envMapIntensity = 1.8; mats.glass.needsUpdate = true; }
      recs.forEach(function (rec) { try { dressLevel(rec, M); } catch (e) { /* skip this level */ } });
      // site pad under the building, with a gold outline: the "subject" of the scene
      var g0 = recs[0].grp.slab.children.filter(function (c) { return c.geometry && c.geometry.parameters && c.geometry.parameters.width > 6; })[0];
      if (g0 && t.buildingGroup && !t.buildingGroup.userData.sitePad) {
        var p = g0.geometry.parameters, pw = p.width + 9, pd = p.depth + 9, pad = new THREE.Group(); pad.name = 'sitePad';
        var slabTop = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.05, pd), M.pad); slabTop.position.set(g0.position.x, 0.03, g0.position.z); slabTop.receiveShadow = true; pad.add(slabTop);
        [[pw, 0.12, 0, pd / 2], [pw, 0.12, 0, -pd / 2]].forEach(function (a) { var b = new THREE.Mesh(new THREE.BoxGeometry(a[0], 0.02, 0.14), M.outline); b.position.set(g0.position.x, 0.065, g0.position.z + a[3]); pad.add(b); });
        [pd / 2, -pd / 2].forEach(function (sx) { var b = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, pd), M.outline); b.position.set(g0.position.x + sx * (pw / pd), 0.065, g0.position.z); pad.add(b); });
        t.buildingGroup.add(pad); t.buildingGroup.userData.sitePad = pad;
      }
    } catch (e) { if (root.console) console.warn('3D realism skipped', e); }
  }

  // neighbours: quiet, cool-grey massing with softer window glow
  function muteNeighbour(m) {
    try { m.color.setHex(0x9aa0a8); m.roughness = 0.96; if ('emissiveIntensity' in m) m.emissiveIntensity = 0.5; } catch (e) { /* keep original */ }
  }

  root.BIM3DRealism = { dress: dress, muteNeighbour: muteNeighbour };
})(typeof self !== 'undefined' ? self : this);
