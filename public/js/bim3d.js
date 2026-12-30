/*
 * bim3d.js  (ApexGrid v4.5.2)  -  Command Center 3D / 4D viewport engine
 * Replaces ONLY the centre viewport engine of the ERP.  It keeps the ERP's `state.three` contract, so the
 * existing controls (view modes, layers, explode slider, camera presets, floor click, Floor Matrix) keep working.
 *
 *  - Civil Defense building 21.05 m x 21.30 m: GF = 11 open shops (no glass), F1-F7 = 4 flats / floor,
 *    stepped Penthouse (F8 = "PH") and Roof that are hidden while PH = 0 %.
 *  - 4 modes: Complete 3D, Blueprint, Hologram, Live Progress (crane + props only in Live Progress)
 *  - Day/Night driven by the ERP theme (<html class="dark">) through a MutationObserver
 *  - 5D quantities / cost, click-to-inspect, custom model loader for the 2D -> 3D builder
 */
(function (global) {
  'use strict';
  var BIM3D = global.BIM3D = global.BIM3D || {};
  var U = BIM3D.U;

  var W = 21.05, D = 21.30, HX = W / 2, HZ = D / 2, T = 0.25, SLAB = 0.2;
  BIM3D.DIM = { W: W, D: D };
  BIM3D.SITE = { lat: 23.52062, lng: 58.50361, name: 'Civil Defense Building, Al Amerat, Muscat' };

  // unit rates in OMR (editable in Accounts > 5D); stored by bim-ops.js
  BIM3D.rates = { concrete: 48, rebar: 0.52, block: 5.2, plaster: 2.4, paint: 1.6, tile: 8.5, window: 95, door: 70, mep: 14, shop: 650 };

  var LEVELS = [
    { key: 'GROUND FLOOR', tag: 'GF', label: 'Ground Floor (11 Shops)', y: 0.0, h: 4.0, type: 'ground' },
    { key: 'FLOOR 1', tag: 'F1', label: 'Floor 1', y: 4.0, h: 3.2, type: 'typ' },
    { key: 'FLOOR 2', tag: 'F2', label: 'Floor 2', y: 7.2, h: 3.2, type: 'typ' },
    { key: 'FLOOR 3', tag: 'F3', label: 'Floor 3', y: 10.4, h: 3.2, type: 'typ' },
    { key: 'FLOOR 4', tag: 'F4', label: 'Floor 4', y: 13.6, h: 3.2, type: 'typ' },
    { key: 'FLOOR 5', tag: 'F5', label: 'Floor 5', y: 16.8, h: 3.2, type: 'typ' },
    { key: 'FLOOR 6', tag: 'F6', label: 'Floor 6', y: 20.0, h: 3.2, type: 'typ' },
    { key: 'FLOOR 7', tag: 'F7', label: 'Floor 7', y: 23.2, h: 3.2, type: 'typ' },
    { key: 'FLOOR 8', tag: 'PH', label: 'Penthouse (stepped)', y: 26.4, h: 3.2, type: 'ph' },
    { key: 'ROOF TOP', tag: 'RF', label: 'Roof Top & Bulkhead', y: 29.6, h: 2.8, type: 'roof' }
  ];
  BIM3D.LEVELS = LEVELS;

  var ctx = null, env = null, custom = null, observer = null, tickRaf = 0, lastTick = 0;
  var inspectEl = null, lastInspect = null;

  // ---------------- materials ----------------
  var M = null;
  function mats() {
    if (M) return M;
    M = {
      col: new THREE.MeshStandardMaterial({ color: 0xa9acaf, roughness: 0.85, metalness: 0.02 }),
      slab: new THREE.MeshStandardMaterial({ color: 0xb9bbbd, roughness: 0.9, metalness: 0.02 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0x9cc8e8, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.38, side: THREE.DoubleSide }),
      door: new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.6 }),
      shutter: new THREE.MeshStandardMaterial({ color: 0x7e8791, roughness: 0.5, metalness: 0.6 }),
      sign: [0xd94a3d, 0x2a7de1, 0x2faa5b, 0xe0a826, 0x8a4fd0, 0x16a3b8, 0xe8663d, 0x4455aa, 0x98a62b, 0xc44e8a, 0x3b9a8e].map(function (c) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }); }),
      tile: new THREE.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.35, metalness: 0.05 }),
      conduit: new THREE.LineBasicMaterial({ color: 0xff8c00 }),
      pipe: new THREE.LineBasicMaterial({ color: 0x38bdf8 }),
      prop: new THREE.MeshStandardMaterial({ color: 0x3f8bd9, roughness: 0.6, metalness: 0.4 }),
      form: new THREE.MeshStandardMaterial({ color: 0xb4824a, roughness: 0.9, transparent: true, opacity: 0.85 }),
      tank: new THREE.MeshStandardMaterial({ color: 0x2f6fbf, roughness: 0.5 }),
      parapet: new THREE.MeshStandardMaterial({ color: 0xcfc9bc, roughness: 0.9 })
    };
    return M;
  }

  // ---------------- geometry helpers ----------------
  function wallGeo(len, h, holes) {
    var s = new THREE.Shape();
    s.moveTo(-len / 2, 0); s.lineTo(len / 2, 0); s.lineTo(len / 2, h); s.lineTo(-len / 2, h); s.lineTo(-len / 2, 0);
    (holes || []).forEach(function (o) {
      var p = new THREE.Path(); p.moveTo(o.u0, o.v0); p.lineTo(o.u0, o.v1); p.lineTo(o.u1, o.v1); p.lineTo(o.u1, o.v0); p.lineTo(o.u0, o.v0); s.holes.push(p);
    });
    var g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false }); g.translate(0, 0, -T / 2); return g;
  }
  function winHole(cu, w, sill, hh) { return { u0: cu - w / 2, u1: cu + w / 2, v0: sill, v1: sill + hh }; }

  // ---------------- level builder ----------------
  function makeLevelRec(def, index) {
    var m = mats();
    var outer = new THREE.Group(); outer.userData.levelKey = def.key;      // moved by the Floor Separation slider
    var g = new THREE.Group(); g.position.y = def.y; g.userData.levelKey = def.key; outer.add(g);
    var rec = {
      key: def.key, shortTag: def.tag, label: def.label, index: index, y: def.y, h: def.h, type: def.type, group: outer, inner: g,
      grp: {}, meshes: [], edgeLines: [], flats: [], quant: { concreteCol: 0, concreteSlab: 0, rebarKg: 0, blockM2: 0, plasterM2: 0, paintM2: 0, tileM2: 0, windows: 0, doors: 0, mepM2: 0, shops: 0 },
      wallMat: new THREE.MeshStandardMaterial({ color: 0xa8a49c, roughness: 0.93 })
    };
    ['cols', 'colSteel', 'walls', 'openings', 'slab', 'slabSteel', 'finish', 'mep', 'props', 'extras'].forEach(function (k) { var s = new THREE.Group(); s.name = k; g.add(s); rec.grp[k] = s; });
    ['colsGhost', 'wallsGhost', 'openingsGhost', 'slabGhost'].forEach(function (k) { var s = new THREE.Group(); s.name = k; g.add(s); rec.grp[k] = s; });
    rec.slabPivot = rec.grp.slab; // slab group origin sits at slab base
    return rec;
  }

  function addEl(rec, part, geo, mat, x, y, z, info, opt) {
    opt = opt || {};
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z); if (opt.ry) mesh.rotation.y = opt.ry;
    mesh.castShadow = !(ctx && ctx.software); mesh.receiveShadow = true;
    mesh.userData = { levelKey: rec.key, part: part, info: info || {}, m: { real: mat, blue: U.shared().blueFill, holo: U.shared().holoFill } };
    (opt.parent || rec.grp[part]).add(mesh); rec.meshes.push(mesh);
    var ghostKey = part + 'Ghost';
    if (rec.grp[ghostKey] && !opt.noGhost) {
      var ln = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), U.shared().ghost);
      ln.position.copy(mesh.position); ln.rotation.copy(mesh.rotation); rec.grp[ghostKey].add(ln);
    }
    return mesh;
  }

  // flats are the 4 corner apartments; shops are the 11 bays of the ground floor
  function buildFlatPlates(rec, rects) {
    rects.forEach(function (r, i) {
      var mat = new THREE.MeshStandardMaterial({ color: 0xb9bbbd, roughness: 0.4 });
      var geo = new THREE.BoxGeometry(r.w, 0.03, r.d);
      var mesh = new THREE.Mesh(geo, mat); mesh.position.set(r.x, 0.04, r.z);
      mesh.userData = { levelKey: rec.key, part: 'finish', info: { elType: r.shop ? 'Shop' : 'Flat', name: r.name, unitIndex: i, area: +(r.w * r.d).toFixed(1) }, m: { real: mat, blue: U.shared().blueFill, holo: U.shared().holoFill } };
      rec.grp.finish.add(mesh); rec.meshes.push(mesh); rec.flats.push({ mesh: mesh, mat: mat, name: r.name, idx: i, shop: !!r.shop });
      rec.quant.tileM2 += r.w * r.d;
    });
  }

  function buildTypical(rec, def) {
    var m = mats(), q = rec.quant, ch = def.h - SLAB;
    // --- columns 5 x 5 grid
    var xs = [-HX + 0.2, -5.2, 0, 5.2, HX - 0.2], zs = [-HZ + 0.2, -5.3, 0, 5.3, HZ - 0.2];
    var cg = new THREE.BoxGeometry(0.30, ch, 0.40), steelPts = [];
    xs.forEach(function (x, i) { zs.forEach(function (z, j) {
      addEl(rec, 'cols', cg, m.col, x, ch / 2, z, { elType: 'Column', name: 'C' + (i + 1) + String.fromCharCode(65 + j), dims: '0.30 x 0.40 x ' + ch.toFixed(2) + ' m', vol: 0.3 * 0.4 * ch });
      q.concreteCol += 0.3 * 0.4 * ch;
      [[-.1, -.15], [.1, -.15], [-.1, .15], [.1, .15]].forEach(function (o) { steelPts.push(new THREE.Vector3(x + o[0], 0, z + o[1]), new THREE.Vector3(x + o[0], ch, z + o[1])); });
      for (var yy = 0.3; yy < ch; yy += 0.4) { steelPts.push(new THREE.Vector3(x - .1, yy, z - .15), new THREE.Vector3(x + .1, yy, z - .15), new THREE.Vector3(x + .1, yy, z + .15), new THREE.Vector3(x - .1, yy, z + .15)); }
    }); });
    rec.grp.colSteel.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(steelPts), U.shared().steel));
    q.rebarKg += q.concreteCol * 120;

    // --- slab (top of the level) with a stair / lift void
    var sg = new THREE.BoxGeometry(W, SLAB, D);
    var slabMesh = addEl(rec, 'slab', sg, m.slab, 0, SLAB / 2, 0, { elType: 'Slab', name: 'Slab @ +' + (def.y + def.h).toFixed(2) + ' m', dims: W + ' x ' + D + ' x ' + SLAB + ' m', vol: W * D * SLAB });
    rec.grp.slab.position.y = ch;  rec.grp.slabGhost.position.y = ch; rec.grp.slabSteel.position.y = ch;
    q.concreteSlab += W * D * SLAB; q.rebarKg += W * D * SLAB * 110;
    var rb = []; for (var rx = -HX + 0.5; rx < HX; rx += 1.0) rb.push(new THREE.Vector3(rx, SLAB + 0.02, -HZ + .3), new THREE.Vector3(rx, SLAB + 0.02, HZ - .3));
    for (var rz = -HZ + 0.5; rz < HZ; rz += 1.0) rb.push(new THREE.Vector3(-HX + .3, SLAB + 0.02, rz), new THREE.Vector3(HX - .3, SLAB + 0.02, rz));
    rec.grp.slabSteel.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rb), U.shared().steel));

    var isGround = def.type === 'ground';
    var hw = HX - T / 2, hz = HZ - T / 2;
    // --- perimeter walls
    function wall(cx, cz, len, ry, holes, name, thick) {
      var geo = wallGeo(len, ch, holes);
      var wallArea = len * ch; (holes || []).forEach(function (o) { wallArea -= (o.u1 - o.u0) * (o.v1 - o.v0); });
      q.blockM2 += wallArea; q.plasterM2 += wallArea * 2; q.paintM2 += wallArea * 2;
      addEl(rec, 'walls', geo, rec.wallMat, cx, 0, cz, { elType: 'Wall', name: name, dims: len.toFixed(2) + ' m x ' + ch.toFixed(2) + ' m x ' + T + ' m', area: +wallArea.toFixed(1) }, { ry: ry });
    }
    function windows(cs, w, sill, hh, name, cx, cz, ry, normalAxis) {
      cs.forEach(function (c, k) {
        var gm = new THREE.BoxGeometry(w - 0.04, hh - 0.04, 0.05);
        var px = normalAxis === 'z' ? cx + c : cx, pz = normalAxis === 'z' ? cz : cz + c;
        addEl(rec, 'openings', gm, m.glass, px, sill + hh / 2, pz, { elType: 'Window', name: name + ' W' + (k + 1), dims: w.toFixed(1) + ' x ' + hh.toFixed(1) + ' m', count: 1 }, { ry: ry });
        q.windows += 1;
      });
    }
    var wx = [-7.5, -3.0, 3.0, 7.5];
    if (isGround) {
      // GF: open shop fronts (no front wall, no glass), solid back + side walls with vents only
      wall(0, -hz, W - T, 0, [], 'Back wall (N)');
      wall(-hw, 0, D, Math.PI / 2, [], 'West wall');
      wall(hw, 0, D, Math.PI / 2, [], 'East wall');
    } else {
      var holesX = wx.map(function (c) { return winHole(c, 1.6, 0.9, 1.4); });
      wall(0, hz, W - T, 0, holesX, 'Front wall (S)'); wall(0, -hz, W - T, 0, holesX, 'Back wall (N)');
      var holesZ = [-7.5, -3.0, 3.0, 7.5].map(function (c) { return winHole(c, 1.6, 0.9, 1.4); });
      wall(-hw, 0, D, Math.PI / 2, holesZ, 'West wall'); wall(hw, 0, D, Math.PI / 2, holesZ, 'East wall');
      windows(wx, 1.6, 0.9, 1.4, 'S', 0, hz, 0, 'z'); windows(wx, 1.6, 0.9, 1.4, 'N', 0, -hz, 0, 'z');
      windows([-7.5, -3.0, 3.0, 7.5], 1.6, 0.9, 1.4, 'W', -hw, 0, Math.PI / 2, 'x'); windows([-7.5, -3.0, 3.0, 7.5], 1.6, 0.9, 1.4, 'E', hw, 0, Math.PI / 2, 'x');
    }

    if (isGround) {
      // 11 shops along the south frontage: 10 partitions + signboards + roll-up shutters (open, zero glass)
      var sw = (W - 2 * 0.2) / 11, sd = 9.0;
      var rects = [];
      for (var s = 0; s < 11; s++) {
        var sx = -HX + 0.2 + sw * (s + 0.5);
        rects.push({ x: sx, z: HZ - 0.2 - sd / 2, w: sw - 0.15, d: sd - 0.2, name: 'Shop ' + (s + 1), shop: true });
        if (s > 0) { var px = -HX + 0.2 + sw * s; var geo = wallGeo(sd, ch, []); addEl(rec, 'walls', geo, rec.wallMat, px, 0, HZ - 0.2 - sd / 2, { elType: 'Wall', name: 'Shop partition ' + s, dims: sd + ' m x ' + ch.toFixed(2) + ' m', area: +(sd * ch).toFixed(1) }, { ry: Math.PI / 2 }); q.blockM2 += sd * ch; q.plasterM2 += sd * ch * 2; q.paintM2 += sd * ch * 2; }
        var sg2 = new THREE.BoxGeometry(sw - 0.1, 0.55, 0.14);
        addEl(rec, 'extras', sg2, m.sign[s % m.sign.length], sx, ch - 0.45, HZ + 0.1, { elType: 'Shop sign', name: 'Sign shop ' + (s + 1), dims: (sw - 0.1).toFixed(2) + ' x 0.55 m' }, { noGhost: true });
        var shG = new THREE.BoxGeometry(sw - 0.3, 0.5, 0.08);
        addEl(rec, 'extras', shG, m.shutter, sx, ch - 1.0, HZ - 0.15, { elType: 'Shutter box', name: 'Shutter shop ' + (s + 1) }, { noGhost: true });
        q.shops += 1;
      }
      // rear service wall / lobby partition
      var back = wallGeo(W - 0.6, ch, [{ u0: -1.0, u1: 1.0, v0: 0, v1: 2.4 }]);
      addEl(rec, 'walls', back, rec.wallMat, 0, 0, HZ - 0.2 - sd, { elType: 'Wall', name: 'Shop rear wall', dims: (W - .6).toFixed(1) + ' m x ' + ch.toFixed(2) + ' m', area: +((W - .6) * ch).toFixed(1) });
      q.blockM2 += (W - 0.6) * ch; q.plasterM2 += (W - 0.6) * ch * 2; q.paintM2 += (W - 0.6) * ch * 2;
      buildFlatPlates(rec, rects);
    } else {
      // central core (stair + lift) and the 4-flat partition cross
      var core = 4.4, gap = core / 2;
      var cw1 = wallGeo(core, ch, [{ u0: -0.5, u1: 0.5, v0: 0, v1: 2.1 }]);
      addEl(rec, 'walls', cw1, rec.wallMat, 0, 0, gap, { elType: 'Core wall', name: 'Core S' }); addEl(rec, 'walls', wallGeo(core, ch, []), rec.wallMat, 0, 0, -gap, { elType: 'Core wall', name: 'Core N' });
      addEl(rec, 'walls', wallGeo(core, ch, []), rec.wallMat, -gap, 0, 0, { elType: 'Core wall', name: 'Core W' }, { ry: Math.PI / 2 }); addEl(rec, 'walls', wallGeo(core, ch, []), rec.wallMat, gap, 0, 0, { elType: 'Core wall', name: 'Core E' }, { ry: Math.PI / 2 });
      q.blockM2 += core * ch * 4; q.plasterM2 += core * ch * 8; q.paintM2 += core * ch * 8;
      // partitions between flats, each with one 0.9 x 2.1 door
      var pl = hz - gap, ph = (HX - T) - gap;
      [[0, -(gap + (hz - gap) / 2), pl - 0, 0, 'N'], [0, gap + (hz - gap) / 2, pl, 0, 'S']].forEach(function (p) {
        var geo = wallGeo(pl, ch, [{ u0: -pl / 2 + 1.2, u1: -pl / 2 + 2.1, v0: 0, v1: 2.1 }]);
        addEl(rec, 'walls', geo, rec.wallMat, p[0], 0, p[1], { elType: 'Partition', name: 'Flat partition ' + p[4], dims: pl.toFixed(2) + ' m x ' + ch.toFixed(2) + ' m' }, { ry: Math.PI / 2 });
        q.blockM2 += pl * ch - 1.9; q.plasterM2 += (pl * ch - 1.9) * 2; q.paintM2 += (pl * ch - 1.9) * 2;
        addEl(rec, 'openings', new THREE.BoxGeometry(0.06, 2.1, 0.9), m.door, p[0], 1.05, p[1] - pl / 2 + 1.65, { elType: 'Door', name: 'Flat door ' + p[4], dims: '0.9 x 2.1 m', count: 1 });
        q.doors += 1;
      });
      [-1, 1].forEach(function (sgn) {
        var geo = wallGeo(ph, ch, [{ u0: -ph / 2 + 1.2, u1: -ph / 2 + 2.1, v0: 0, v1: 2.1 }]);
        addEl(rec, 'walls', geo, rec.wallMat, sgn * (gap + ph / 2), 0, 0, { elType: 'Partition', name: 'Flat partition ' + (sgn > 0 ? 'E' : 'W'), dims: ph.toFixed(2) + ' m x ' + ch.toFixed(2) + ' m' });
        q.blockM2 += ph * ch - 1.9; q.plasterM2 += (ph * ch - 1.9) * 2; q.paintM2 += (ph * ch - 1.9) * 2;
        addEl(rec, 'openings', new THREE.BoxGeometry(0.9, 2.1, 0.06), m.door, sgn * (gap + ph / 2) - ph / 2 + 1.65, 1.05, 0, { elType: 'Door', name: 'Flat door ' + (sgn > 0 ? 'E' : 'W'), dims: '0.9 x 2.1 m', count: 1 });
        q.doors += 1;
      });
      // stair flight (visual) inside the core
      for (var st = 0; st < 12; st++) addEl(rec, 'extras', new THREE.BoxGeometry(1.0, 0.16, 0.28), m.slab, -0.8, 0.12 + st * (ch / 26), -1.7 + st * 0.28, { elType: 'Stair', name: 'Stair tread ' + (st + 1) }, { noGhost: true });
      var names = [['NW', -1, -1], ['NE', 1, -1], ['SW', -1, 1], ['SE', 1, 1]];
      var fl = rec.key.replace('FLOOR ', '');
      var flRects = names.map(function (n, i) { return { x: n[1] * (gap + (HX - T - gap) / 2 + 0.0), z: n[2] * (gap + (hz - gap) / 2), w: HX - T - gap - 0.1, d: hz - gap - 0.1, name: 'Flat ' + fl + '0' + (i + 1) }; });
      flRects[0].x = -(gap + (HX - T - gap) / 2); flRects[2].x = flRects[0].x; flRects[1].x = -flRects[0].x; flRects[3].x = -flRects[0].x;
      buildFlatPlates(rec, flRects);
      // roof parapet on the top typical floor (visible when the stepped PH is hidden)
      if (def.key === 'FLOOR 7') {
        [[0, hz, W, 0], [0, -hz, W, 0], [-hw, 0, D, Math.PI / 2], [hw, 0, D, Math.PI / 2]].forEach(function (p, i) {
          var geo = wallGeo(p[2] - 0.2, 1.0, []);
          var mesh = addEl(rec, 'extras', geo, m.parapet, p[0], ch + SLAB, p[1], { elType: 'Parapet', name: 'Parapet ' + (i + 1) }, { ry: p[3], noGhost: true });
          mesh.userData.isParapet = true;
        });
      }
    }
    q.mepM2 += W * D;
    q.tileM2 = Math.max(q.tileM2, 0.0001);
    // MEP conduit / pipe runs (orange + blue) shown when electrical + plumbing fittings progress
    var mp = [], mq = [];
    for (var k = -9; k <= 9; k += 1.5) { mp.push(new THREE.Vector3(k, 0.12, -HZ + 0.7), new THREE.Vector3(k, 0.12, HZ - 0.7)); mq.push(new THREE.Vector3(-HX + 0.7, 0.2, k), new THREE.Vector3(HX - 0.7, 0.2, k)); }
    rec.grp.mep.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(mp), m.conduit)); rec.grp.mep.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(mq), m.pipe));
    // shoring props + form-work under the slab (Live Progress only)
    for (var px2 = -HX + 1.2; px2 < HX; px2 += 2.4) for (var pz2 = -HZ + 1.2; pz2 < HZ; pz2 += 2.4) {
      var pr = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, ch - 0.05, 6), m.prop); pr.position.set(px2, (ch - 0.05) / 2, pz2); rec.grp.props.add(pr);
    }
    var fm = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.05, D - 0.2), m.form); fm.position.set(0, ch - 0.03, 0); rec.grp.props.add(fm);
  }

  // stepped penthouse + roof
  var PH = { w: 15.05, d: 13.3, cz: -3.0 };
  function buildPenthouse(rec, def) {
    var m = mats(), q = rec.quant, ch = def.h - SLAB;
    var hw = PH.w / 2, hd = PH.d / 2, cz = PH.cz;
    var xs = [-hw + 0.2, -hw / 2, 0, hw / 2, hw - 0.2], zs = [cz - hd + 0.2, cz, cz + hd - 0.2];
    var cg = new THREE.BoxGeometry(0.30, ch, 0.40), steelPts = [];
    xs.forEach(function (x, i) { zs.forEach(function (z, j) {
      addEl(rec, 'cols', cg, m.col, x, ch / 2, z, { elType: 'Column', name: 'PH-C' + (i + 1) + String.fromCharCode(65 + j), dims: '0.30 x 0.40 x ' + ch.toFixed(2) + ' m', vol: 0.3 * 0.4 * ch }); q.concreteCol += 0.3 * 0.4 * ch;
      [[-.1, -.15], [.1, -.15], [-.1, .15], [.1, .15]].forEach(function (o) { steelPts.push(new THREE.Vector3(x + o[0], 0, z + o[1]), new THREE.Vector3(x + o[0], ch, z + o[1])); });
    }); });
    rec.grp.colSteel.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(steelPts), U.shared().steel)); q.rebarKg += q.concreteCol * 120;
    addEl(rec, 'slab', new THREE.BoxGeometry(PH.w, SLAB, PH.d), m.slab, 0, SLAB / 2, cz, { elType: 'Slab', name: 'Penthouse slab @ +29.60 m', dims: PH.w + ' x ' + PH.d + ' x ' + SLAB + ' m', vol: PH.w * PH.d * SLAB });
    rec.grp.slab.position.y = ch; rec.grp.slabGhost.position.y = ch; rec.grp.slabSteel.position.y = ch;
    q.concreteSlab += PH.w * PH.d * SLAB; q.rebarKg += PH.w * PH.d * SLAB * 110;
    var holes = [-4.5, 0, 4.5].map(function (c) { return winHole(c, 1.8, 0.9, 1.6); });
    function wall(cx, cz2, len, ry, hs, name) { var a = len * ch; (hs || []).forEach(function (o) { a -= (o.u1 - o.u0) * (o.v1 - o.v0); }); q.blockM2 += a; q.plasterM2 += a * 2; q.paintM2 += a * 2; addEl(rec, 'walls', wallGeo(len, ch, hs), rec.wallMat, cx, 0, cz2, { elType: 'Wall', name: name, dims: len.toFixed(2) + ' m x ' + ch.toFixed(2) + ' m', area: +a.toFixed(1) }, { ry: ry }); }
    wall(0, cz + hd - T / 2, PH.w - T, 0, holes, 'PH front wall'); wall(0, cz - hd + T / 2, PH.w - T, 0, holes, 'PH back wall');
    var hz2 = [-3.5, 0, 3.5].map(function (c) { return winHole(c, 1.6, 0.9, 1.6); });
    wall(-hw + T / 2, cz, PH.d, Math.PI / 2, hz2, 'PH west wall'); wall(hw - T / 2, cz, PH.d, Math.PI / 2, hz2, 'PH east wall');
    [[0, cz + hd, 'S', 'z'], [0, cz - hd, 'N', 'z']].forEach(function (p) { [-4.5, 0, 4.5].forEach(function (c, k) { addEl(rec, 'openings', new THREE.BoxGeometry(1.76, 1.56, 0.05), m.glass, c, 0.9 + 0.8, p[1] + (p[2] === 'S' ? -T / 2 : T / 2), { elType: 'Window', name: 'PH ' + p[2] + ' W' + (k + 1), dims: '1.8 x 1.6 m', count: 1 }); q.windows++; }); });
    [[-hw, 'W'], [hw, 'E']].forEach(function (p) { [-3.5, 0, 3.5].forEach(function (c, k) { addEl(rec, 'openings', new THREE.BoxGeometry(0.05, 1.56, 1.56), m.glass, p[0] + (p[1] === 'W' ? T / 2 : -T / 2), 1.7, cz + c, { elType: 'Window', name: 'PH ' + p[1] + ' W' + (k + 1), dims: '1.6 x 1.6 m', count: 1 }); q.windows++; }); });
    var rects = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(function (n, i) { return { x: n[0] * (hw / 2), z: cz + n[1] * (hd / 2), w: hw - 0.6, d: hd - 0.6, name: 'Flat 80' + (i + 1) + ' (PH)' }; });
    buildFlatPlates(rec, rects);
    addEl(rec, 'walls', wallGeo(PH.d - 0.5, ch, [{ u0: -0.5, u1: 0.5, v0: 0, v1: 2.1 }]), rec.wallMat, 0, 0, cz, { elType: 'Partition', name: 'PH partition', dims: (PH.d - .5).toFixed(1) + ' m' }, { ry: Math.PI / 2 }); q.blockM2 += (PH.d - .5) * ch; q.plasterM2 += (PH.d - .5) * ch * 2; q.paintM2 += (PH.d - .5) * ch * 2;
    q.mepM2 += PH.w * PH.d;
    var mp = []; for (var k = -7; k <= 7; k += 1.5) mp.push(new THREE.Vector3(k, 0.12, cz - hd + 0.6), new THREE.Vector3(k, 0.12, cz + hd - 0.6));
    rec.grp.mep.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(mp), m.conduit));
    for (var px = -hw + 1.2; px < hw; px += 2.4) for (var pz = cz - hd + 1.2; pz < cz + hd; pz += 2.4) { var pr = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, ch - 0.05, 6), m.prop); pr.position.set(px, (ch - 0.05) / 2, pz); rec.grp.props.add(pr); }
  }
  function buildRoof(rec, def) {
    var m = mats(), q = rec.quant;
    // second step: roof slab over the penthouse, parapet, bulkhead (stair/lift head) and water tank
    addEl(rec, 'slab', new THREE.BoxGeometry(PH.w - 0.6, SLAB, PH.d - 0.6), m.slab, 0, SLAB / 2, PH.cz, { elType: 'Roof slab', name: 'Roof slab @ +29.80 m', dims: (PH.w - .6).toFixed(2) + ' x ' + (PH.d - .6).toFixed(2) + ' x ' + SLAB + ' m', vol: (PH.w - .6) * (PH.d - .6) * SLAB });
    rec.grp.slab.position.y = 0; rec.grp.slabGhost.position.y = 0; rec.grp.slabSteel.position.y = 0;
    q.concreteSlab += (PH.w - .6) * (PH.d - .6) * SLAB; q.rebarKg += q.concreteSlab * 110;
    var bh = addEl(rec, 'walls', new THREE.BoxGeometry(4.4, 2.4, 4.4), rec.wallMat, 4.5, SLAB + 1.2, PH.cz - 2.5, { elType: 'Bulkhead', name: 'Stair & lift head', dims: '4.4 x 4.4 x 2.4 m', area: 4.4 * 2.4 * 4 }); q.blockM2 += 4.4 * 2.4 * 4; q.plasterM2 += 4.4 * 2.4 * 8; q.paintM2 += 4.4 * 2.4 * 8;
    var tk = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 16), m.tank); tk.position.set(-4.5, SLAB + 0.9 + 0.3, PH.cz - 2.5); tk.userData = { levelKey: rec.key, part: 'extras', info: { elType: 'Water tank', name: 'Roof water tank', dims: 'dia 2.2 m x 1.8 m' }, m: { real: m.tank, blue: U.shared().blueFill, holo: U.shared().holoFill } }; rec.grp.extras.add(tk); rec.meshes.push(tk);
    [[0, PH.cz + (PH.d - .6) / 2, PH.w - .6, 0], [0, PH.cz - (PH.d - .6) / 2, PH.w - .6, 0], [-(PH.w - .6) / 2, PH.cz, PH.d - .6, Math.PI / 2], [(PH.w - .6) / 2, PH.cz, PH.d - .6, Math.PI / 2]].forEach(function (p, i) {
      var pm = addEl(rec, 'extras', wallGeo(p[2], 0.9, []), m.parapet, p[0], SLAB, p[1], { elType: 'Parapet', name: 'Roof parapet ' + (i + 1) }, { ry: p[3], noGhost: true });
    });
    q.mepM2 += 40;
  }

  // custom building generated by the 2D -> 3D builder (vector rectangles in metres)
  function buildCustomLevel(rec, def, spec) {
    var m = mats(), q = rec.quant, ch = def.h - SLAB, fw = spec.footprint.w, fd = spec.footprint.d;
    var fx = spec.footprint.cx || 0, fz = spec.footprint.cz || 0;
    addEl(rec, 'slab', new THREE.BoxGeometry(fw, SLAB, fd), m.slab, fx, SLAB / 2, fz, { elType: 'Slab', name: 'Slab @ +' + (def.y + def.h).toFixed(2) + ' m', dims: fw.toFixed(1) + ' x ' + fd.toFixed(1) + ' x ' + SLAB + ' m', vol: fw * fd * SLAB });
    rec.grp.slab.position.y = ch; rec.grp.slabGhost.position.y = ch; rec.grp.slabSteel.position.y = ch;
    q.concreteSlab += fw * fd * SLAB; q.rebarKg += fw * fd * SLAB * 110; q.mepM2 += fw * fd; q.tileM2 += fw * fd * 0.8;
    var steelPts = [];
    (spec.walls || []).forEach(function (r, i) {
      var geo = new THREE.BoxGeometry(r.w, ch, r.d);
      var area = 2 * (r.w + r.d) * ch * 0.5; q.blockM2 += area; q.plasterM2 += area * 2; q.paintM2 += area * 2;
      addEl(rec, 'walls', geo, rec.wallMat, r.x, ch / 2, r.z, { elType: 'Wall', name: 'Wall ' + (i + 1), dims: r.w.toFixed(2) + ' x ' + r.d.toFixed(2) + ' m', area: +area.toFixed(1) });
    });
    (spec.cols || []).forEach(function (c, i) {
      addEl(rec, 'cols', new THREE.BoxGeometry(0.3, ch, 0.3), m.col, c.x, ch / 2, c.z, { elType: 'Column', name: 'C' + (i + 1), dims: '0.30 x 0.30 x ' + ch.toFixed(2) + ' m', vol: 0.09 * ch }); q.concreteCol += 0.09 * ch; q.rebarKg += 0.09 * ch * 120;
      steelPts.push(new THREE.Vector3(c.x, 0, c.z), new THREE.Vector3(c.x, ch, c.z));
    });
    if (steelPts.length) rec.grp.colSteel.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(steelPts), U.shared().steel));
    var flo = new THREE.Mesh(new THREE.BoxGeometry(fw - 0.4, 0.03, fd - 0.4), new THREE.MeshStandardMaterial({ color: 0xb9bbbd, roughness: 0.4 })); flo.position.set(fx, 0.04, fz);
    flo.userData = { levelKey: rec.key, part: 'finish', info: { elType: 'Floor', name: rec.label + ' finish', area: +(fw * fd).toFixed(1) }, m: { real: flo.material, blue: U.shared().blueFill, holo: U.shared().holoFill } };
    rec.grp.finish.add(flo); rec.meshes.push(flo); rec.flats.push({ mesh: flo, mat: flo.material, name: rec.label, idx: 0 });
    var prp = new THREE.Mesh(new THREE.BoxGeometry(fw - 0.2, 0.05, fd - 0.2), m.form); prp.position.set(fx, ch - 0.03, fz); rec.grp.props.add(prp);
  }

  // ---------------- labels ----------------
  function makeLabel(rec) {
    var cv = document.createElement('canvas'); cv.width = 460; cv.height = 112;
    var tex = new THREE.CanvasTexture(cv); tex.minFilter = THREE.LinearFilter;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(9.2, 2.25, 1); sp.position.set(-HX - 7.4, rec.h / 2, 0); sp.renderOrder = 20; sp.userData.levelKey = rec.key;
    rec.grp.labels = new THREE.Group(); rec.grp.labels.add(sp); rec.inner.add(rec.grp.labels);
    var ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-HX - 2.4, rec.h / 2, 0), new THREE.Vector3(-HX, rec.h / 2, 0)]), new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 }));
    rec.grp.labels.add(ln);
    rec.labelCanvas = cv; rec.labelTex = tex; rec.labelSprite = sp;
  }
  function drawLabel(rec, pct, sel, dark) {
    var c = rec.labelCanvas, g = c.getContext('2d'), w = c.width, h = c.height;
    g.clearRect(0, 0, w, h);
    g.fillStyle = sel ? (dark ? 'rgba(8,51,82,.95)' : 'rgba(224,242,254,.97)') : (dark ? 'rgba(11,20,38,.88)' : 'rgba(255,255,255,.92)');
    g.strokeStyle = sel ? (dark ? '#22d3ee' : '#0284c7') : (dark ? 'rgba(56,189,248,.42)' : 'rgba(51,65,85,.3)'); g.lineWidth = sel ? 5 : 3;
    g.beginPath(); if (g.roundRect) g.roundRect(6, 6, w - 12, h - 12, 22); else g.rect(6, 6, w - 12, h - 12); g.fill(); g.stroke();
    g.fillStyle = sel ? (dark ? '#22d3ee' : '#0284c7') : (dark ? '#1e3a5f' : '#e2e8f0'); g.fillRect(18, 22, 86, 68);
    g.fillStyle = sel ? (dark ? '#041221' : '#fff') : (dark ? '#e2e8f0' : '#0f172a'); g.font = '700 34px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(rec.shortTag, 61, 57);
    g.textAlign = 'left'; g.fillStyle = dark ? '#f1f5f9' : '#0f172a'; g.font = '700 30px sans-serif'; g.fillText(rec.label.length > 22 ? rec.label.slice(0, 21) + '…' : rec.label, 120, 44);
    g.fillStyle = sel ? (dark ? '#67e8f9' : '#0369a1') : (dark ? '#94a3b8' : '#475569'); g.font = '600 24px monospace'; g.fillText('EL +' + rec.y.toFixed(1) + 'm' + (pct != null ? ' · ' + pct + '%' : ''), 120, 82);
    rec.labelTex.needsUpdate = true;
  }

  // ---------------- build / dispose ----------------
  function disposeLevels(t) {
    (t.levelRecords || []).forEach(function (rec) { if (rec.group.parent) rec.group.parent.remove(rec.group); rec.group.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); });
    t.levelRecords = [];
  }
  function buildLevels(t) {
    var bg = t.buildingGroup;
    var defs = LEVELS;
    if (custom) {
      var n = Math.max(1, Math.min(40, custom.floors | 0)), fh = custom.floorH || 3.2;
      defs = []; var y = 0;
      for (var i = 0; i < n; i++) { var h = i === 0 ? (custom.groundH || 4.0) : fh; defs.push({ key: i === 0 ? 'GROUND FLOOR' : 'FLOOR ' + i, tag: i === 0 ? 'GF' : 'F' + i, label: i === 0 ? 'Ground Floor' : 'Floor ' + i, y: y, h: h, type: 'custom' }); y += h; }
      defs.push({ key: 'ROOF TOP', tag: 'RF', label: 'Roof Top', y: y, h: 2.8, type: 'croof' });
    }
    var recs = defs.map(function (d, i) {
      var rec = makeLevelRec(d, i);
      if (d.type === 'ground' || d.type === 'typ') buildTypical(rec, d);
      else if (d.type === 'ph') buildPenthouse(rec, d);
      else if (d.type === 'roof') buildRoof(rec, d);
      else if (d.type === 'custom') buildCustomLevel(rec, d, custom);
      else if (d.type === 'croof') { addEl(rec, 'slab', new THREE.BoxGeometry(custom.footprint.w, SLAB, custom.footprint.d), mats().slab, custom.footprint.cx || 0, SLAB / 2, custom.footprint.cz || 0, { elType: 'Roof slab', name: 'Roof slab' }); }
      makeLabel(rec); bg.add(rec.group); return rec;
    });
    t.levelRecords = recs;
    try { if (window.BIM3DRealism) window.BIM3DRealism.dress(t, recs, mats()); } catch (e) { /* decoration only */ } // B 4.7.0: real detail on the project building
  }

  // ---------------- progress / modes ----------------
  function setColor(mat, hex) { mat.color.setHex(hex); }
  function lerpHex(a, b, k) { return new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, k))).getHex(); }
  function flatRowsFor(key, state) {
    var mm = key.match(/FLOOR\s*(\d+)/); if (!mm) return [];
    var nm = ('Floor ' + mm[1]).toUpperCase();
    return (state.data.flatReport || []).filter(function (r) { return String(r.floor).toUpperCase() === nm; });
  }
  function openingsRatio(state) {
    var ms = (state.data.milestones || []).find(function (x) { return /wood|alumin|door|window/i.test(String(x.milestone)); });
    return ms ? Math.max(0, Math.min(1, (Number(ms.progress) || 0) / 100)) : 0;
  }
  function slabRatio(c) { return c.slabConcrete.isDone ? 1 : Math.max(0, Math.min(1, c.slabConcrete.ratio)); }

  BIM3D.ratios = function (key) {
    var c = ctx.getFloorComponentProgress(key);
    return {
      cols: Math.min(1, c.colConcrete.ratio * 0.75 + c.colSteel.ratio * 0.25), colConc: c.colConcrete.ratio, colSteel: c.colSteel.ratio,
      slab: Math.min(1, c.slabConcrete.ratio * 0.75 + c.slabSteel.ratio * 0.25), slabConc: slabRatio(c), slabSteel: c.slabSteel.ratio,
      walls: c.blockWork.ratio, plaster: c.wallFinishRatio || 0, tile: c.floorFinishRatio || 0, mep: ((c.mepFixRatio || 0) * 0.6 + (c.wallMepRatio || 0) * 0.4), comp: c
    };
  };

  function levelVisibleByPH(rec, state) {
    if (custom) return true;
    if (rec.type !== 'ph' && rec.type !== 'roof') return true;
    var f = ctx.getFloorSummaries().find(function (x) { return x.key === 'FLOOR 8'; });
    return !!(f && f.combinedPct > 0);
  }

  BIM3D.apply = function () {
    var t = ctx.state.three, state = ctx.state;
    if (!t.levelRecords || !t.levelRecords.length) return;
    var dark = document.documentElement.classList.contains('dark');
    var mode = t.viewMode || 'progress', prog = mode === 'progress', neon = mode === 'hologram' || mode === 'blueprint', complete = mode === 'complete';
    var activeKey = t.selectedLevelKey || state.selectedFloorKey;
    var L = t.layers || {};
    var floorMap = {}; ctx.getFloorSummaries().forEach(function (f) { floorMap[f.key] = f; });
    var openR = openingsRatio(state);
    var anySlabOpen = false;

    env.setMode(mode); env.setCraneVisible(prog && !custom);
    U.applyMode(t.allMeshes, mode);

    t.levelRecords.forEach(function (rec) {
      var vis = levelVisibleByPH(rec, state) && !(t.isolate && rec.key !== activeKey);
      rec.group.visible = vis;
      if (!vis) return;
      var r = BIM3D.ratios(rec.key), g = rec.grp;
      var sel = rec.key === activeKey;
      var dimOthers = false;
      // layers
      g.cols.visible = L.columns !== false; g.colSteel.visible = L.columns !== false && prog; g.colsGhost.visible = L.columns !== false;
      g.walls.visible = L.walls !== false; g.wallsGhost.visible = L.walls !== false;
      g.slab.visible = L.slabs !== false; g.slabGhost.visible = L.slabs !== false; g.slabSteel.visible = L.slabs !== false && prog;
      g.openings.visible = L.openings !== false; g.openingsGhost.visible = L.openings !== false;
      g.finish.visible = L.finishing !== false; g.mep.visible = L.finishing !== false; g.extras.visible = true;
      g.labels.visible = L.labels !== false;
      g.props.visible = prog && !custom && r.colConc > 0.3 && r.slabConc < 1;

      if (prog) {
        var cs = Math.max(r.cols, 0.0001);
        g.cols.scale.y = cs; g.cols.visible = g.cols.visible && r.cols > 0.001;
        g.colsGhost.visible = g.colsGhost.visible && r.cols < 0.999;
        g.colSteel.scale.y = Math.max(r.colSteel, 0.0001); g.colSteel.visible = g.colSteel.visible && r.colSteel > 0.001 && r.colConc < 0.999;
        g.walls.scale.y = Math.max(r.walls, 0.0001); g.walls.visible = g.walls.visible && r.walls > 0.001;
        g.wallsGhost.visible = g.wallsGhost.visible && r.walls < 0.999;
        g.slab.scale.y = Math.max(r.slabConc, 0.0001); g.slab.visible = g.slab.visible && r.slabConc > 0.001;
        g.slabGhost.visible = g.slabGhost.visible && r.slabConc < 0.999;
        g.slabSteel.visible = g.slabSteel.visible && r.slabSteel > 0.001 && r.slabConc < 0.999;
        g.openings.visible = g.openings.visible && openR > 0.001; g.openingsGhost.visible = g.openingsGhost.visible && openR < 0.999;
        g.mep.visible = g.mep.visible && r.mep > 0.001;
        // finishing tint (block grey -> plaster -> painted)
        setColor(rec.wallMat, lerpHex(lerpHex(0xa8a49c, 0xd9cfbd, r.plaster * 1.4), 0xf3eee4, Math.max(0, r.plaster - 0.6) * 2.5));
        g.finish.children.forEach(function (fm) { fm.visible = true; });
      } else {
        [g.cols, g.walls, g.slab].forEach(function (x) { x.scale.y = 1; });
        g.colSteel.scale.y = 1; g.openings.visible = g.openings.visible && true;
        g.colsGhost.visible = g.wallsGhost.visible = g.slabGhost.visible = g.openingsGhost.visible = neon && (L.walls !== false);
        if (!neon) { g.colsGhost.visible = g.wallsGhost.visible = g.slabGhost.visible = g.openingsGhost.visible = false; }
        g.mep.visible = g.mep.visible && !neon && complete;
        setColor(rec.wallMat, neon ? 0xcfe9ff : 0xf0ebe0);
      }
      // per-flat finishing colour (Stage-2 Flat Report -> 3D)
      var rows = flatRowsFor(rec.key, state);
      rec.flats.forEach(function (fl, i) {
        var pct = prog ? (rows[i] ? Number(rows[i].overall) || 0 : (floorMap[rec.key] ? floorMap[rec.key].s2Pct : 0)) : 100;
        fl.pct = prog ? pct : 100;
        fl.mat.color.setHex(lerpHex(0xb9bbbd, 0xe6d8bf, pct / 100));
        fl.mesh.userData.info.progress = Math.round(prog ? pct : (rows[i] ? Number(rows[i].overall) || 0 : 0));
      });
      // selection highlight + label
      var f = floorMap[rec.key];
      var pctTxt = rec.key === 'ROOF TOP' ? null : (f ? f.combinedPct : null);
      drawLabel(rec, pctTxt, sel, dark);
      rec.labelSprite.material.opacity = (t.isolate || sel || !t.isolate) ? 1 : 0.6;
      // selected floor shimmer via emissive on wall material
      rec.wallMat.emissive = rec.wallMat.emissive || new THREE.Color(0);
      rec.wallMat.emissive.setHex(sel && !neon ? 0x06324a : 0x000000);
      anySlabOpen = anySlabOpen || g.props.visible;
    });
    // lights per mode
    var lt = env.lights;
    if (neon) { lt.hemi.intensity = 0.8; lt.key.intensity = 0.4; lt.fill.intensity = 0.4; }
    else env.setDay(env.dayState);
    if (t.renderer) { t.renderer.toneMapping = neon ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; }
    if (t.scanPlane) t.scanPlane.visible = mode === 'hologram';
    ctx.requestRender(0);
    try { document.dispatchEvent(new Event('bim-applied')); } catch (e) {}
  };

  // ---------------- 5D quantities / cost ----------------
  BIM3D.costLines = function (rec) {
    var q = rec.quant, R = BIM3D.rates, r = BIM3D.ratios(rec.key);
    var concrete = q.concreteCol + q.concreteSlab;
    var lines = [
      { id: 'concrete', item: 'Structural concrete', unit: 'm³', total: concrete, done: q.concreteCol * r.colConc + q.concreteSlab * r.slabConc, rate: R.concrete },
      { id: 'rebar', item: 'Reinforcement steel', unit: 'kg', total: q.rebarKg, done: q.concreteCol * 120 * r.colSteel + q.concreteSlab * 110 * r.slabSteel, rate: R.rebar },
      { id: 'block', item: 'Blockwork', unit: 'm²', total: q.blockM2, done: q.blockM2 * r.walls, rate: R.block },
      { id: 'plaster', item: 'Plaster', unit: 'm²', total: q.plasterM2, done: q.plasterM2 * Math.min(1, r.plaster * 1.0), rate: R.plaster },
      { id: 'paint', item: 'Paint', unit: 'm²', total: q.paintM2, done: q.paintM2 * (r.comp.wallFinishRatio ? Math.max(0, (r.comp.wallFinishRatio - 0.45) / 0.55) : 0), rate: R.paint },
      { id: 'tile', item: 'Floor & wall tiles', unit: 'm²', total: q.tileM2, done: q.tileM2 * r.tile, rate: R.tile },
      { id: 'window', item: 'Windows (alum./glass)', unit: 'no.', total: q.windows, done: q.windows * openingsRatio(ctx.state), rate: R.window },
      { id: 'door', item: 'Doors', unit: 'no.', total: q.doors, done: q.doors * openingsRatio(ctx.state), rate: R.door },
      { id: 'mep', item: 'MEP first & second fix', unit: 'm²', total: q.mepM2, done: q.mepM2 * r.mep, rate: R.mep }
    ];
    if (q.shops) lines.push({ id: 'shop', item: 'Shop fronts / shutters', unit: 'no.', total: q.shops, done: q.shops * r.walls * (r.plaster > 0 ? 1 : 0.5), rate: R.shop });
    lines.forEach(function (l) { l.costTotal = l.total * l.rate; l.costDone = l.done * l.rate; });
    return lines;
  };
  BIM3D.boq = function () {
    var t = ctx.state.three, out = { floors: [], totals: { bac: 0, earned: 0 }, items: {} };
    try { var br = window.__erpBridge || window.ERPBridge, fs = br && br.getFloorSummaries && br.getFloorSummaries(); if (fs && !fs.length) return out; } catch (e) { /* keep the model quantities */ } // B 4.5.22: a building with no floor records has no BOQ (the 9-level reference model is not its budget)
    (t.levelRecords || []).forEach(function (rec) {
      if (!levelVisibleByPH(rec, ctx.state) && rec.type !== 'ph' && rec.type !== 'roof') return;
      var lines = BIM3D.costLines(rec), bac = 0, ev = 0;
      lines.forEach(function (l) {
        bac += l.costTotal; ev += l.costDone;
        var it = out.items[l.id] = out.items[l.id] || { id: l.id, item: l.item, unit: l.unit, total: 0, done: 0, costTotal: 0, costDone: 0 };
        it.total += l.total; it.done += l.done; it.costTotal += l.costTotal; it.costDone += l.costDone;
      });
      out.floors.push({ key: rec.key, tag: rec.shortTag, label: rec.label, bac: bac, earned: ev, pct: bac ? ev / bac * 100 : 0, lines: lines, hidden: !levelVisibleByPH(rec, ctx.state) });
      out.totals.bac += bac; out.totals.earned += ev;
    });
    return out;
  };

  // ---------------- click-to-inspect ----------------
  function ensureInspector() {
    if (inspectEl) return inspectEl;
    var host = document.getElementById('three-container'); if (!host) return null;
    inspectEl = document.createElement('div'); inspectEl.id = 'bim-inspect'; inspectEl.className = 'bim-inspect'; inspectEl.style.display = 'none';
    host.appendChild(inspectEl); return inspectEl;
  }
  BIM3D.describe = function (mesh) {
    var info = mesh.userData.info || {}, key = mesh.userData.levelKey, rec = (ctx.state.three.levelRecords || []).find(function (r) { return r.key === key; });
    var r = BIM3D.ratios(key), part = mesh.userData.part, R = BIM3D.rates, cost = 0, pct = 0, state = 'Built';
    if (part === 'cols') { pct = r.cols; cost = (info.vol || 0) * (R.concrete + 120 * R.rebar); }
    else if (part === 'slab') { pct = r.slab; cost = (info.vol || 0) * (R.concrete + 110 * R.rebar); }
    else if (part === 'walls') { pct = r.walls; cost = (info.area || 0) * (R.block + 2 * R.plaster + 2 * R.paint); }
    else if (part === 'openings') { pct = openingsRatio(ctx.state); cost = info.elType === 'Door' ? R.door : R.window; }
    else if (part === 'finish') { pct = (info.progress || 0) / 100; cost = (info.area || 0) * (R.tile + R.mep); }
    else { pct = 1; cost = 0; }
    pct = Math.round(Math.max(0, Math.min(1, pct)) * 100);
    state = pct >= 100 ? 'Complete' : (pct > 0 ? 'In progress' : 'Not started');
    var d = { levelKey: key, level: rec ? rec.label : key, elType: info.elType || part, name: info.name || '', dims: info.dims || '', qty: info.vol ? info.vol.toFixed(2) + ' m³' : (info.area ? info.area + ' m²' : (info.count ? info.count + ' no.' : '')), pct: pct, status: state, costOMR: +cost.toFixed(3), earnedOMR: +(cost * pct / 100).toFixed(3) };
    return d;
  };
  BIM3D.showInspect = function (d) {
    lastInspect = d; var el = ensureInspector(); if (!el) return;
    el.innerHTML = '<button type="button" class="bim-x" aria-label="Close">×</button><div class="bim-i-h">' + esc(d.elType) + ' · ' + esc(d.name) + '</div>' +
      '<div class="bim-i-r"><span>Level</span><b>' + esc(d.level) + '</b></div>' + (d.dims ? '<div class="bim-i-r"><span>Size</span><b>' + esc(d.dims) + '</b></div>' : '') + (d.qty ? '<div class="bim-i-r"><span>Quantity</span><b>' + esc(d.qty) + '</b></div>' : '') +
      '<div class="bim-i-r"><span>Progress</span><b>' + d.pct + '% · ' + esc(d.status) + '</b></div>' +
      '<div class="bim-i-r"><span>5D cost</span><b>' + d.costOMR.toLocaleString('en-US', { minimumFractionDigits: 3 }) + ' OMR</b></div>' +
      '<div class="bim-i-r"><span>Earned</span><b>' + d.earnedOMR.toLocaleString('en-US', { minimumFractionDigits: 3 }) + ' OMR</b></div>';
    el.style.display = 'block';
    el.querySelector('.bim-x').onclick = function () { el.style.display = 'none'; };
    try { document.dispatchEvent(new CustomEvent('bim-inspect', { detail: d })); } catch (e) {}
  };
  BIM3D.lastInspect = function () { return lastInspect; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------------- init ----------------
  function detectSoftware(renderer) {
    try { var gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'); if (dbg) return /SwiftShader|llvmpipe|Software Rasterizer/i.test(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || ''); } catch (e) {}
    return false;
  }

  function rebuildEnv(t, seed, mountains) {
    if (env) env.dispose();
    env = BIM3D.Env(t.scene, { software: t.isSoftwareGl, seed: seed || 0, mountains: mountains !== false });
    t.lightRefs = { hemi: env.lights.hemi, key: env.lights.key, fill: env.lights.fill };
    t.allMeshes = [];
    BIM3D.env = env;
  }
  function collectBuildingMeshes(t) {
    var list = [];
    t.levelRecords.forEach(function (rec) { rec.meshes.forEach(function (m) { list.push(m); }); });
    t.buildingMeshes = list;
    t.allMeshes = list;
  }

  BIM3D.init = function (c) {
    ctx = c; var state = c.state, t = state.three;
    var container = document.getElementById('three-container'), canvas = document.getElementById('three-canvas');
    if (!window.THREE || !container || !canvas) return false;
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    var software = detectSoftware(renderer); ctx.software = software;
    var Q = window.BIM3DQuality ? window.BIM3DQuality.apply(renderer, software) : null; if (Q) software = Q.software; // B 4.8.0: device-aware quality tiers (shadows, pixel ratio) decided from the real GPU
    if (!Q) { renderer.setPixelRatio(software ? 1 : Math.min(window.devicePixelRatio || 1, 2)); renderer.shadowMap.enabled = !software; }
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace; else renderer.outputEncoding = THREE.sRGBEncoding;
    var scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xd7e6f3, 260, 1500);
    var camera = new THREE.PerspectiveCamera(38, 1, 0.4, 3000); camera.position.set(48, 34, 52);
    var buildingGroup = new THREE.Group(); scene.add(buildingGroup);
    state.three = t = Object.assign(t, { renderer: renderer, scene: scene, camera: camera, buildingGroup: buildingGroup, isSoftwareGl: software, raycaster: new THREE.Raycaster() });
    mats();
    rebuildEnv(t, 0, true);
    if (window.BIM3DQuality) window.BIM3DQuality.environment(renderer, scene); // B 4.8.0: reflections from a GPU-baked environment map
    buildLevels(t); collectBuildingMeshes(t);
    // scan plane (hologram)
    var scan = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0x00d2ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); scan.rotation.x = -Math.PI / 2; scan.visible = false; buildingGroup.add(scan); t.scanPlane = scan;
    t.gridHelper = env.grid;

    var controls = null;
    if (THREE.OrbitControls) {
      controls = new THREE.OrbitControls(camera, canvas);
      controls.enableDamping = !software; controls.dampingFactor = 0.08; controls.screenSpacePanning = true;
      controls.autoRotate = !!t.autoRotate; controls.autoRotateSpeed = 0.65; controls.minDistance = 12; controls.maxDistance = 420; controls.maxPolarAngle = Math.PI * 0.495;
      controls.target.set(-1.5, 15.8, 0); controls.update();
      controls.addEventListener('start', function () { t.userMovedCamera = true; });
      controls.addEventListener('change', function () { ctx.requestRender(software ? 0 : 350); });
    }
    t.controls = controls;

    // click -> select floor + inspect element
    var down = null;
    canvas.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('pointerup', function (e) {
      if (!down) return; var dist = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null; if (dist > 5) return;
      var rect = canvas.getBoundingClientRect();
      var ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      t.raycaster.setFromCamera(ndc, camera);
      var hits = t.raycaster.intersectObjects(buildingGroup.children, true).filter(function (h) {
        var cur = h.object; while (cur) { if (!cur.visible) return false; cur = cur.parent; }
        return (h.object.isMesh || h.object.isSprite) && h.object.userData.levelKey && !(h.object.material && h.object.material.opacity < 0.01);
      });
      if (!hits.length) return;
      var o = hits[0].object, k = o.userData.levelKey;
      t.selectedLevelKey = k; if (k !== 'ROOF TOP') state.selectedFloorKey = k;
      if (o.isMesh && o.userData.info) BIM3D.showInspect(BIM3D.describe(o));
      ctx.renderAll();
    });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', function () { ctx.requestRender(0); });

    // Day / Night follows the ERP theme (Muscat local-time auto theme) through a MutationObserver
    var syncTheme = function () {
      var dark = document.documentElement.classList.contains('dark');
      env.setDay(!dark); BIM3D.apply(); ctx.requestRender(0); updatePill(!dark);
    };
    if (observer) observer.disconnect();
    observer = new MutationObserver(function (muts) { for (var i = 0; i < muts.length; i++) if (muts[i].attributeName === 'class') { syncTheme(); break; } });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    env.setDay(!document.documentElement.classList.contains('dark'));
    ensurePill(); updatePill(env.dayState);

    BIM3D.resize();
    BIM3D.apply();
    window.addEventListener('resize', BIM3D.resize);
    if (typeof ResizeObserver !== 'undefined') { var ro = new ResizeObserver(function () { BIM3D.resize(); }); ro.observe(container); t._resizeObserver = ro; }
    startTick(t);
    return true;
  };

  function ensurePill() {
    var host = document.getElementById('three-container'); if (!host || document.getElementById('bim-daynight')) return;
    var p = document.createElement('div'); p.id = 'bim-daynight'; p.className = 'bim-daynight mono'; host.appendChild(p);
  }
  function updatePill(day) {
    var p = document.getElementById('bim-daynight'); if (!p) return;
    var ar = document.documentElement.dir === 'rtl' || document.documentElement.lang === 'ar';
    p.textContent = (day ? '☀ ' : '☾ ') + (ar ? (day ? 'نهار · مسقط' : 'ليل · مسقط') : (day ? 'Day · Muscat' : 'Night · Muscat'));
  }

  BIM3D.resize = function () {
    var t = ctx && ctx.state.three, container = document.getElementById('three-container');
    if (!t || !t.renderer || !container) return;
    var w = Math.max(1, container.clientWidth || 560), h = Math.max(1, container.clientHeight || 435);
    var cv = t.renderer.domElement;
    if (cv.width === w && cv.height === h && Math.abs((t.camera.aspect || 0) - w / h) < 0.0001) return;
    t.renderer.setSize(w, h, false); t.camera.aspect = w / h; t.camera.updateProjectionMatrix();
    if (!t.userMovedCamera) { ctx.setCameraPreset(t.cameraPreset || 'iso'); return; }
    ctx.requestRender(0);
  };
  BIM3D.updateTheme = function () {
    if (!env) return;
    var dark = document.documentElement.classList.contains('dark');
    env.setDay(!dark); updatePill(!dark); BIM3D.apply();
  };

  function startTick(t) {
    if (tickRaf) cancelAnimationFrame(tickRaf);
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function loop(ts) {
      tickRaf = requestAnimationFrame(loop);
      if (t.isSoftwareGl || reduce || document.hidden) return;
      var dash = document.getElementById('tab-dashboard'); if (!dash || !dash.classList.contains('active')) return;
      if (ts - lastTick < 50) return; var dt = Math.min(0.1, (ts - lastTick) / 1000); lastTick = ts;
      env.update(dt); ctx.requestRender(0);
    }
    tickRaf = requestAnimationFrame(loop);
  }

  // ---------------- custom (2D -> 3D) model ----------------
  BIM3D.loadCustom = function (spec) {
    var t = ctx.state.three;
    custom = spec || null;
    disposeLevels(t); buildLevels(t); collectBuildingMeshes(t);
    var seedN = custom ? Math.abs(Math.round((custom.site.lat * 1000 + custom.site.lng * 1000))) % 997 + 1 : 0;
    var nearOman = !custom || (custom.site.lat > 16 && custom.site.lat < 27 && custom.site.lng > 51 && custom.site.lng < 60);
    rebuildEnv(t, seedN, nearOman);
    t.allMeshes = t.buildingMeshes; t.gridHelper = env.grid;
    env.setDay(!document.documentElement.classList.contains('dark'));
    t.selectedLevelKey = 'GROUND FLOOR';
    t.explodeTarget = t.explodeCurrent = 0;
    ctx.setCameraPreset(t.cameraPreset || 'iso');
    BIM3D.apply(); ctx.renderAll();
    return t.levelRecords.length;
  };
  BIM3D.getCustom = function () { return custom; };
  BIM3D.isCustom = function () { return !!custom; };
  BIM3D.setView = function (m) { if (!ctx) return; ctx.state.three.viewMode = m; document.querySelectorAll('[data-view-mode]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view-mode') === m); }); BIM3D.apply(); };
})(window);
