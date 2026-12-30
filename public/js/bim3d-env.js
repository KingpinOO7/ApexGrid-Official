/*
 * bim3d-env.js  (ApexGrid v4.5.2)
 * Environment for the Command Center 3D viewport: sky, day/night lighting, desert ground, Al Amerat
 * (Muscat) mountains, multi-lane highway with moving traffic, flanking buildings, street lamps,
 * the stationary tower crane (Live Progress only) and shared material helpers.
 * Pure Three.js r128, no network, no API keys.  Exposed as window.BIM3D.Env / window.BIM3D.U
 */
(function (global) {
  'use strict';
  var BIM3D = global.BIM3D = global.BIM3D || {};

  // ---------- shared helpers ----------
  var U = BIM3D.U = {};
  U.mats = null;
  function ensureShared() {
    if (U.mats) return U.mats;
    U.mats = {
      blueFill: new THREE.MeshBasicMaterial({ color: 0x2f8fff, transparent: true, opacity: 0.07, depthWrite: false }),
      holoFill: new THREE.MeshBasicMaterial({ color: 0x00d2ff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }),
      blueWire: new THREE.MeshBasicMaterial({ color: 0x2f8fff, wireframe: true, transparent: true, opacity: 0.35, depthWrite: false }),
      holoWire: new THREE.MeshBasicMaterial({ color: 0x00d2ff, wireframe: true, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }),
      edge: new THREE.LineBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0.85 }),
      ghost: new THREE.LineBasicMaterial({ color: 0xc8844e, transparent: true, opacity: 0.55 }),
      steel: new THREE.LineBasicMaterial({ color: 0xd9a066, transparent: true, opacity: 0.9 })
    };
    return U.mats;
  }
  U.shared = ensureShared;

  // register a mesh so the 4 view modes can swap its material
  U.reg = function (list, mesh, real, kind) {
    var m = ensureShared();
    var wire = kind === 'terrain';
    mesh.userData.m = { real: real, blue: wire ? m.blueWire : m.blueFill, holo: wire ? m.holoWire : m.holoFill };
    mesh.material = real;
    list.push(mesh);
    return mesh;
  };
  U.applyMode = function (list, mode) {
    var k = mode === 'blueprint' ? 'blue' : (mode === 'hologram' ? 'holo' : 'real');
    for (var i = 0; i < list.length; i++) { var o = list[i]; if (o.userData.m) o.material = o.userData.m[k]; }
  };
  // edge outline for a mesh (visible only in blueprint / hologram)
  U.edgeOf = function (mesh, edgeList) {
    var ln = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), ensureShared().edge);
    ln.visible = false; ln.userData.isEdge = true; mesh.add(ln); edgeList.push(ln); return ln;
  };
  U.box = function (w, h, d, mat, x, y, z, parent) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x || 0, y || 0, z || 0);
    if (parent) parent.add(m); return m;
  };
  U.rng = function (seed) { var s = (seed >>> 0) || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  U.glowTex = function () {
    if (U._glow) return U._glow;
    var c = document.createElement('canvas'); c.width = c.height = 64; var g = c.getContext('2d');
    var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    U._glow = new THREE.CanvasTexture(c); return U._glow;
  };

  function facadeTextures() {
    var W = 128, H = 128;
    var d = document.createElement('canvas'); d.width = W; d.height = H;
    var e = document.createElement('canvas'); e.width = W; e.height = H;
    var g = d.getContext('2d'), n = e.getContext('2d');
    g.fillStyle = '#cfc7b8'; g.fillRect(0, 0, W, H);
    n.fillStyle = '#000'; n.fillRect(0, 0, W, H);
    var r = U.rng(77);
    for (var i = 0; i < 2; i++) for (var j = 0; j < 2; j++) {
      var x = 14 + i * 58, y = 20 + j * 56;
      g.fillStyle = '#26384d'; g.fillRect(x, y, 42, 34);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y, 42, 9);
      g.strokeStyle = '#8f8778'; g.lineWidth = 3; g.strokeRect(x, y, 42, 34);
      if (r() > 0.42) { n.fillStyle = r() > .5 ? '#ffd9a0' : '#fff2cf'; n.fillRect(x + 2, y + 2, 38, 30); }
    }
    var a = new THREE.CanvasTexture(d), b = new THREE.CanvasTexture(e);
    [a, b].forEach(function (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (THREE.sRGBEncoding && 'encoding' in t) t.encoding = THREE.sRGBEncoding; });
    return { day: a, night: b };
  }

  function roadTexture() {
    var c = document.createElement('canvas'); c.width = 512; c.height = 256; var g = c.getContext('2d');
    g.fillStyle = '#2b2d31'; g.fillRect(0, 0, 512, 256);
    var r = U.rng(5); for (var i = 0; i < 1800; i++) { g.fillStyle = 'rgba(255,255,255,' + (r() * .05) + ')'; g.fillRect(r() * 512, r() * 256, 2, 2); }
    // 3 lanes + 3 lanes (canvas height maps to road width, 24 m ~ 256 px)
    g.fillStyle = '#e9e9e9'; g.fillRect(0, 4, 512, 4); g.fillRect(0, 248, 512, 4);          // edge lines
    g.fillStyle = '#e9c34a'; g.fillRect(0, 124, 512, 3); g.fillRect(0, 130, 512, 3);        // median double line
    g.fillStyle = '#e9e9e9';
    [54, 88, 168, 202].forEach(function (y) { for (var x = 0; x < 512; x += 64) g.fillRect(x, y, 32, 3); });
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 1);
    if (THREE.sRGBEncoding && 'encoding' in t) t.encoding = THREE.sRGBEncoding;
    return t;
  }

  // ---------- the environment ----------
  BIM3D.Env = function (scene, opts) {
    opts = opts || {};
    var shared = ensureShared();
    var env = {};
    var list = [];          // registered meshes (mode-swappable)
    var edges = [];         // outline lines for blueprint / hologram
    var root = new THREE.Group(); root.name = 'bim-env'; scene.add(root);
    var fac = facadeTextures();
    var facadeMats = [];
    var lamps = [], lampLights = [], cars = [], glowSprites = [];
    var isDay = true, mode = 'progress';
    var software = !!opts.software;
    var seedN = opts.seed || 0, jr = U.rng(seedN * 7919 + 13), extra = [];
    var jit = function (v) { return seedN ? v * (0.8 + jr() * 0.55) : v; };

    // --- lighting rig ---
    var hemi = new THREE.HemisphereLight(0xcfe3ff, 0x8a7a64, 0.7); scene.add(hemi); extra.push(hemi);
    var sun = new THREE.DirectionalLight(0xfff0d2, 1.9); sun.position.set(70, 95, 55); sun.castShadow = !software;
    sun.shadow.mapSize.set(2048, 2048); var sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 10; sc.far = 260; sun.shadow.bias = -0.0006;
    scene.add(sun); scene.add(sun.target); extra.push(sun, sun.target);
    var fill = new THREE.DirectionalLight(0x9db8ff, 0.35); fill.position.set(-60, 40, -40); scene.add(fill); extra.push(fill);
    env.lights = { hemi: hemi, key: sun, fill: fill };

    // --- sky dome ---
    var skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x3d86d6) }, hor: { value: new THREE.Color(0xcfe6ff) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying vec3 vP; void main(){ float h = clamp(vP.y*1.35+0.05,0.0,1.0); gl_FragColor = vec4(mix(hor, top, pow(h,0.7)),1.0); }'
    });
    var sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), skyMat); sky.renderOrder = -10; root.add(sky);
    var starPos = []; var rs = U.rng(11);
    for (var i = 0; i < 700; i++) { var th = rs() * Math.PI * 2, ph = Math.acos(rs() * 0.95); var R = 1700; starPos.push(R * Math.sin(ph) * Math.cos(th), R * Math.cos(ph), R * Math.sin(ph) * Math.sin(th)); }
    var starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    var stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.9, fog: false, depthWrite: false })); root.add(stars);
    var disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: U.glowTex(), color: 0xfff1c4, transparent: true, depthWrite: false, fog: false })); disc.scale.set(260, 260, 1); disc.position.set(700, 640, 500); root.add(disc);

    // --- ground ---
    var groundMat = new THREE.MeshStandardMaterial({ color: 0xc9b48d, roughness: 1, metalness: 0 });
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(3400, 3400, 1, 1), groundMat); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true;
    U.reg(list, ground, groundMat); root.add(ground);
    var gridH = new THREE.GridHelper(600, 120, 0x2f8fff, 0x1a3a63); gridH.position.y = -0.02; gridH.material.transparent = true; gridH.material.opacity = 0.0; root.add(gridH);
    env.grid = gridH;
    // site plot (concrete / gravel pad) + sidewalks
    var padMat = new THREE.MeshStandardMaterial({ color: 0xa9a59b, roughness: 0.95 });
    var pad = new THREE.Mesh(new THREE.BoxGeometry(46, 0.12, 44), padMat); pad.position.set(0, 0.0, 0); pad.receiveShadow = true; U.reg(list, pad, padMat); root.add(pad); U.edgeOf(pad, edges);
    var walkMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: .95 });
    var walk = new THREE.Mesh(new THREE.BoxGeometry(260, 0.18, 4), walkMat); walk.position.set(0, 0.0, 17.5); walk.receiveShadow = true; U.reg(list, walk, walkMat); root.add(walk);
    var svcMat = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: .92 });
    var svc = new THREE.Mesh(new THREE.BoxGeometry(260, 0.1, 5), svcMat); svc.position.set(0, -0.02, 22); svc.receiveShadow = true; U.reg(list, svc, svcMat); root.add(svc);

    // --- highway: 3 lanes each way, median, along the front (south, +z) ---
    var HW_Z = 38, HW_W = 24;
    var hwTex = roadTexture();
    var hwMat = new THREE.MeshStandardMaterial({ map: hwTex, roughness: 0.9, metalness: 0.02 });
    var hw = new THREE.Mesh(new THREE.PlaneGeometry(520, HW_W), hwMat); hw.rotation.x = -Math.PI / 2; hw.position.set(0, 0.03, HW_Z); hw.receiveShadow = true; U.reg(list, hw, hwMat); root.add(hw);
    var medMat = new THREE.MeshStandardMaterial({ color: 0x9a9a96, roughness: .9 });
    var med = new THREE.Mesh(new THREE.BoxGeometry(520, 0.35, 1.6), medMat); med.position.set(0, 0.17, HW_Z); U.reg(list, med, medMat); root.add(med);

    // street lamps along the median and the sidewalk
    function lamp(x, z, h, armDir) {
      var g = new THREE.Group(); g.position.set(x, 0, z);
      var poleM = new THREE.MeshStandardMaterial({ color: 0x4b5058, roughness: .6, metalness: .6 });
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, h, 8), poleM); pole.position.y = h / 2; g.add(pole); U.reg(list, pole, poleM);
      var arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.1), poleM); arm.position.set(armDir * 0.9, h, 0); g.add(arm); U.reg(list, arm, poleM);
      var bulbM = new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0x000000, emissiveIntensity: 1 });
      var bulb = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.3), bulbM); bulb.position.set(armDir * 1.7, h - 0.08, 0); g.add(bulb);
      var gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: U.glowTex(), color: 0xffd9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); gs.scale.set(3.2, 3.2, 1); gs.position.copy(bulb.position); g.add(gs);
      root.add(g); lamps.push({ bulb: bulbM, glow: gs, x: x, z: z, y: h });
      U.reg(list, bulb, bulbM);
    }
    for (var lx = -200; lx <= 200; lx += 28) { lamp(lx, HW_Z, 9, 1); lamp(lx + 14, HW_Z, 9, -1); }
    for (var sx = -40; sx <= 40; sx += 20) lamp(sx, 18.2, 6.5, -1);

    // moving traffic
    var carCols = [0xd9d9d9, 0x1d3557, 0xb02a30, 0x2a2d34, 0xe0b04a, 0x6b7280, 0xf1f5f9, 0x2e7d5b];
    var rc = U.rng(321);
    for (var ci = 0; ci < 26; ci++) {
      var dir = ci % 2 ? 1 : -1;
      var lane = Math.floor(rc() * 3);
      var cz = HW_Z + (dir === 1 ? 1 : -1) * (2.7 + lane * 3.7);
      var cg = new THREE.Group();
      var bodyM = new THREE.MeshStandardMaterial({ color: carCols[ci % carCols.length], roughness: .45, metalness: .55 });
      var body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 1.8), bodyM); body.position.y = 0.65; cg.add(body); U.reg(list, body, bodyM);
      var cabM = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: .2, metalness: .3 });
      var cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 1.6), cabM); cab.position.set(-0.2, 1.4, 0); cg.add(cab); U.reg(list, cab, cabM);
      var hl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 1.3), new THREE.MeshBasicMaterial({ color: 0xfff6d8 })); hl.position.set(2.12, 0.7, 0); cg.add(hl);
      var tl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 1.3), new THREE.MeshBasicMaterial({ color: 0xff2a2a })); tl.position.set(-2.12, 0.7, 0); cg.add(tl);
      cg.position.set(-240 + rc() * 480, 0.05, cz);
      if (dir === -1) cg.rotation.y = Math.PI;
      root.add(cg); cars.push({ g: cg, v: (14 + rc() * 12) * dir });
    }

    // --- flanking buildings ---
    function facadeMat(wm, hm) {
      var m = new THREE.MeshStandardMaterial({ roughness: .85, metalness: .02, emissive: 0x000000 });
      var t = fac.day.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, Math.round(wm / 3.2)), Math.max(1, Math.round(hm / 3.2)));
      var e = fac.night.clone(); e.needsUpdate = true; e.repeat.copy(t.repeat);
      m.map = t; m.emissiveMap = e; facadeMats.push(m); if (window.BIM3DRealism) window.BIM3DRealism.muteNeighbour(m); /* B 4.7.0: quiet grey context buildings */ return m;
    }
    var roofMat = new THREE.MeshStandardMaterial({ color: 0x7c7f84, roughness: .95 }); // 4.7.0: cooler, darker roofs
    function tower(cx, cz, w, d, h, seed) {
      h = jit(h); if (seedN) { cx += (jr() - 0.5) * 3; }
      var mats = [facadeMat(d, h), facadeMat(d, h), roofMat, roofMat, facadeMat(w, h), facadeMat(w, h)];
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats); m.position.set(cx, h / 2, cz); m.castShadow = !software; m.receiveShadow = true;
      m.userData.m = { real: mats, blue: shared.blueFill, holo: shared.holoFill }; list.push(m); root.add(m); U.edgeOf(m, edges);
      var tank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 10), roofMat); tank.position.set(cx + w * 0.25, h + 0.8, cz - d * 0.2); root.add(tank); U.reg(list, tank, roofMat);
      return m;
    }
    // west & east neighbours (kept clear of the 21.05 x 21.30 m Civil Defense building and the crane)
    [[-37, -4, 13, 19, 15], [-37, 17, 13, 14, 11], [-55, 0, 14, 22, 20], [-73, 6, 13, 20, 14],
     [38, -3, 14, 20, 14], [38, 17, 14, 14, 11], [56, 2, 13, 22, 18], [74, 8, 14, 18, 13]].forEach(function (b, i) { tower(b[0], b[1], b[2], b[3], b[4], i); });
    // second row behind (north) and across the highway
    [[-20, -40, 22, 14, 18], [8, -42, 18, 14, 14], [36, -41, 20, 14, 20], [-90, -24, 20, 16, 14], [94, -22, 20, 16, 16],
     [-70, 66, 24, 16, 16], [-20, 68, 22, 14, 13], [30, 66, 24, 16, 17], [76, 68, 22, 14, 14]].forEach(function (b, i) { tower(b[0], b[1], b[2], b[3], b[4], 20 + i); });

    // palms along the sidewalk (Muscat feel)
    var trunkM = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1 }), leafM = new THREE.MeshStandardMaterial({ color: 0x3f7d3a, roughness: .9, side: THREE.DoubleSide });
    for (var pxi = -4; pxi <= 4; pxi++) {
      if (Math.abs(pxi) < 1) continue;
      var pg = new THREE.Group(); pg.position.set(pxi * 11, 0, 19.2);
      var tr = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 6.5, 6), trunkM); tr.position.y = 3.25; pg.add(tr); U.reg(list, tr, trunkM);
      for (var k = 0; k < 7; k++) {
        var lf = new THREE.Mesh(new THREE.ConeGeometry(0.45, 3.4, 4), leafM); lf.position.y = 6.6; lf.rotation.z = Math.PI / 2 - 0.55; lf.rotation.y = k * (Math.PI * 2 / 7);
        var holder = new THREE.Group(); holder.position.y = 6.5; holder.rotation.y = k * (Math.PI * 2 / 7); lf.position.set(1.5, 0, 0); lf.rotation.set(0, 0, -Math.PI / 2 - 0.5); lf.rotation.y = 0; holder.add(lf); pg.add(holder); U.reg(list, lf, leafM);
      }
      root.add(pg);
    }

    // --- Al Amerat / Hajar mountains (north, east and west rim) ---
    var rockMat = new THREE.MeshStandardMaterial({ color: 0x7d6246, roughness: 1, flatShading: true });
    var rockMat2 = new THREE.MeshStandardMaterial({ color: 0x5e4a35, roughness: 1, flatShading: true });
    var rm = U.rng(2025 + seedN);
    var nMount = opts.mountains === false ? 6 : 34;
    for (var mi = 0; mi < nMount; mi++) {
      var ang = (-0.15 + rm() * 1.3) * Math.PI;                       // 0..pi : north half-ring (z negative)
      var dist = 520 + rm() * 320, hgt = 60 + rm() * 130, rad = 80 + rm() * 100;
      var geo = new THREE.ConeGeometry(rad, hgt, 7 + Math.floor(rm() * 3), 3);
      var pa = geo.attributes.position;
      for (var vi = 0; vi < pa.count; vi++) {
        var vy = pa.getY(vi); if (vy > -hgt / 2 + 0.01) { pa.setX(vi, pa.getX(vi) + (rm() - 0.5) * rad * 0.35); pa.setZ(vi, pa.getZ(vi) + (rm() - 0.5) * rad * 0.35); pa.setY(vi, vy + (rm() - 0.5) * hgt * 0.12); }
      }
      geo.computeVertexNormals();
      var mt = new THREE.Mesh(geo, mi % 3 ? rockMat : rockMat2);
      mt.position.set(Math.cos(ang) * dist * 1.25, hgt / 2 - 2, -Math.sin(ang) * dist);
      mt.rotation.y = rm() * 6;
      U.reg(list, mt, mt.material, 'terrain'); root.add(mt);
    }

    // --- tower crane (stationary, Live Progress only) ---
    var crane = new THREE.Group(); crane.name = 'tower-crane'; crane.position.set(17.5, 0, -6.5); root.add(crane);
    var steel = new THREE.MeshStandardMaterial({ color: 0xf4b400, roughness: .5, metalness: .45 });
    var dark = new THREE.MeshStandardMaterial({ color: 0x555b63, roughness: .6, metalness: .5 });
    var MAST = 40;
    var base = U.box(5, 0.9, 5, dark, 0, 0.45, 0, crane); U.reg(list, base, dark);
    [[-.7, -.7], [.7, -.7], [-.7, .7], [.7, .7]].forEach(function (p) { var ch = U.box(0.14, MAST, 0.14, steel, p[0], MAST / 2, p[1], crane); U.reg(list, ch, steel); });
    for (var y = 1.5; y < MAST; y += 1.8) {
      var b1 = U.box(1.5, 0.07, 0.07, steel, 0, y, 0.7, crane); var b2 = U.box(1.5, 0.07, 0.07, steel, 0, y, -0.7, crane);
      var b3 = U.box(0.07, 0.07, 1.5, steel, 0.7, y, 0, crane); var b4 = U.box(0.07, 0.07, 1.5, steel, -0.7, y, 0, crane);
      var dg = U.box(1.9, 0.06, 0.06, steel, 0, y + 0.9, 0.7, crane); dg.rotation.z = 0.78; var dg2 = U.box(1.9, 0.06, 0.06, steel, 0, y + 0.9, -0.7, crane); dg2.rotation.z = -0.78;
      [b1, b2, b3, b4, dg, dg2].forEach(function (o) { U.reg(list, o, steel); });
    }
    var slew = U.box(2.2, 0.8, 2.2, dark, 0, MAST + 0.4, 0, crane); U.reg(list, slew, dark);
    var cab = U.box(1.5, 1.5, 1.8, new THREE.MeshStandardMaterial({ color: 0xe9eef2, roughness: .5 }), 1.4, MAST + 1.4, 0, crane); U.reg(list, cab, cab.material);
    var jib = U.box(28, 0.5, 0.9, steel, 13, MAST + 1.6, 0, crane); U.reg(list, jib, steel);
    var jibTop = U.box(28, 0.12, 0.12, steel, 13, MAST + 2.6, 0, crane); U.reg(list, jibTop, steel);
    for (var jx = -1; jx < 27; jx += 2) { var jd = U.box(2.3, 0.06, 0.06, steel, jx + 1 + 0, MAST + 2.1, 0, crane); jd.rotation.z = (jx / 2) % 2 ? 0.8 : -0.8; U.reg(list, jd, steel); }
    var cjib = U.box(10, 0.5, 0.9, steel, -5.5, MAST + 1.6, 0, crane); U.reg(list, cjib, steel);
    var cw = U.box(2.4, 1.6, 1.4, dark, -9.5, MAST + 0.9, 0, crane); U.reg(list, cw, dark);
    var tip = U.box(0.12, 4, 0.12, steel, 0, MAST + 4.2, 0, crane); U.reg(list, tip, steel);
    var troll = U.box(1.1, 0.4, 1.0, dark, 17, MAST + 1.1, 0, crane); U.reg(list, troll, dark);
    var cable = U.box(0.05, 16, 0.05, dark, 17, MAST - 7, 0, crane); U.reg(list, cable, dark);
    var hook = U.box(0.9, 0.7, 0.9, steel, 17, MAST - 15.2, 0, crane); U.reg(list, hook, steel);
    // floodlights on jib tip, counter-jib and mast top (lit at night)
    var floodM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x000000 });
    var floods = [];
    [[24, MAST + 1.0, 0.5], [-7, MAST + 1.0, 0.5], [0, MAST + 6.4, 0]].forEach(function (p) {
      var fm = U.box(0.8, 0.35, 0.5, floodM, p[0], p[1], p[2], crane); U.reg(list, fm, floodM);
      var gsp = new THREE.Sprite(new THREE.SpriteMaterial({ map: U.glowTex(), color: 0xfff1cf, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); gsp.scale.set(5, 5, 1); gsp.position.set(p[0], p[1], p[2]); crane.add(gsp);
      var sl = new THREE.SpotLight(0xfff0d0, 0, 90, 0.7, 0.5, 1.2); sl.position.set(crane.position.x + p[0], p[1], crane.position.z + p[2]); sl.target.position.set(-1, 12, 0); scene.add(sl); scene.add(sl.target); extra.push(sl, sl.target);
      floods.push({ spot: sl, glow: gsp });
    });
    env.crane = crane;
    env.dispose = function () { scene.remove(root); extra.forEach(function (o) { scene.remove(o); }); };

    // 4 point lights near the building for lamp light at night
    [[-14, 5, 17], [14, 5, 17], [-30, 5, 24], [30, 5, 24]].forEach(function (p) { var pl = new THREE.PointLight(0xffc77a, 0, 48, 1.6); pl.position.set(p[0], p[1] + 2, p[2]); scene.add(pl); extra.push(pl); lampLights.push(pl); });

    // ---------- day / night ----------
    var DAY = { top: 0x3d86d6, hor: 0xbcd6ee, fog: 0xbfd3e4, ground: 0xa8946f, hemi: 0.38, sun: 1.15, fill: 0.2, bg: 0xbcd6ee };
    var NIGHT = { top: 0x040a1c, hor: 0x16274a, fog: 0x0f1b34, ground: 0x4a4638, hemi: 0.22, sun: 0.28, fill: 0.28, bg: 0x0a1226 };
    env.setDay = function (day) {
      isDay = !!day;
      var P = isDay ? DAY : NIGHT;
      skyMat.uniforms.top.value.setHex(P.top); skyMat.uniforms.hor.value.setHex(P.hor);
      stars.visible = !isDay; disc.material.color.setHex(isDay ? 0xfff1c4 : 0xcfe0ff); disc.scale.set(isDay ? 300 : 150, isDay ? 300 : 150, 1);
      disc.position.set(isDay ? 700 : -500, isDay ? 640 : 560, isDay ? 500 : 420);
      hemi.intensity = P.hemi; sun.intensity = P.sun; fill.intensity = P.fill;
      sun.color.setHex(isDay ? 0xfff0d2 : 0x9fb8ff);
      hemi.color.setHex(isDay ? 0xcfe3ff : 0x41588a); hemi.groundColor.setHex(isDay ? 0x8a7a64 : 0x1a1a22);
      groundMat.color.setHex(P.ground);
      if (scene.fog) scene.fog.color.setHex(P.fog);
      lamps.forEach(function (l) { l.bulb.emissive.setHex(isDay ? 0x000000 : 0xffd9a0); l.bulb.emissiveIntensity = isDay ? 0 : 1.6; l.glow.material.opacity = isDay ? 0 : 0.55; });
      lampLights.forEach(function (pl) { pl.intensity = isDay ? 0 : 1.1; });
      floods.forEach(function (f) { f.spot.intensity = isDay ? 0 : 2.4; f.glow.material.opacity = isDay ? 0 : 0.6; });
      floodM.emissive.setHex(isDay ? 0x000000 : 0xfff0d0); floodM.emissiveIntensity = isDay ? 0 : 1.5;
      facadeMats.forEach(function (m) { m.emissive.setHex(isDay ? 0x000000 : 0xffffff); m.emissiveIntensity = isDay ? 0 : 0.95; m.needsUpdate = true; });
      env.applyBackground();
      env.dayState = isDay;
    };
    env.applyBackground = function () {
      var neon = mode === 'blueprint' || mode === 'hologram';
      var P = isDay ? DAY : NIGHT;
      sky.visible = !neon; stars.visible = !neon && !isDay; disc.visible = !neon;
      gridH.material.opacity = neon ? 0.55 : 0.0;
      scene.background = new THREE.Color(neon ? (mode === 'blueprint' ? 0x06214a : 0x02060d) : P.bg);
      if (scene.fog) { scene.fog.color.setHex(neon ? (mode === 'blueprint' ? 0x06214a : 0x02060d) : P.fog); }
    };
    env.setMode = function (m) {
      mode = m; U.applyMode(list, m);
      var neon = m === 'blueprint' || m === 'hologram';
      shared.edge.color.setHex(m === 'hologram' ? 0x00e5ff : 0x7fd4ff);
      edges.forEach(function (l) { l.visible = neon; });
      root.children.forEach(function (c) { if (c.userData && c.userData.isEdge) c.visible = neon; });
      env.applyBackground();
    };
    env.setCraneVisible = function (v) { crane.visible = !!v; floods.forEach(function (f) { f.spot.visible = !!v; f.glow.visible = !!v; }); };
    env.update = function (dt) {
      for (var i = 0; i < cars.length; i++) { var c = cars[i]; c.g.position.x += c.v * dt; if (c.g.position.x > 260) c.g.position.x = -260; if (c.g.position.x < -260) c.g.position.x = 260; }
    };
    env.hasMotion = true;
    env.group = root;
    env.software = software;
    return env;
  };
})(window);
