/* ApexGrid 4.8.0 - GPU quality control for the 3D view.
   IMPLEMENTED here:  shadow mapping (PCF soft), PBR materials (already in bim3d.js), an environment map built on the device GPU
   (PMREM) for reflections on glass and metal, device-aware pixel ratio, automatic quality steps from measured frame times,
   and fallbacks (no shadows on software renderers, no environment map if the GPU cannot make one).
   NOT proven here: how fast it runs on a real iPhone. That must be checked on the device (see IPHONE_3D_TEST.md).
   Override: add ?quality=high|medium|low to the address, or set localStorage apx_quality. "auto" is the default. */
(function (root) {
  'use strict';
  var TIERS = {
    high:   { name: 'high',   ratio: 2,    shadows: true,  size: 2048 },
    medium: { name: 'medium', ratio: 1.75, shadows: true,  size: 1024 },
    low:    { name: 'low',    ratio: 1,    shadows: false, size: 512 }
  };
  var ORDER = ['low', 'medium', 'high'];
  var state = { tier: 'high', ceiling: 'high', renderer: null, software: false, forced: false, samples: [], last: 0, okRuns: 0, info: {} };

  function param() {
    try { var m = /[?&]quality=(high|medium|low|auto)/.exec(root.location.search); if (m) return m[1]; } catch (e) { /* ignore */ }
    try { var v = root.localStorage.getItem('apx_quality'); if (/^(high|medium|low|auto)$/.test(v || '')) return v; } catch (e) { /* ignore */ }
    return 'auto';
  }
  function gpuName(renderer) { try { var gl = renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL) || '') : ''; } catch (e) { return ''; } }
  function isMobile() { var ua = (root.navigator && root.navigator.userAgent) || ''; return /iPhone|iPad|iPod|Android|Mobile/i.test(ua) || (root.matchMedia && root.matchMedia('(pointer:coarse)').matches); }

  function applyTier(name) {
    var r = state.renderer; if (!r) return; var t = TIERS[name]; state.tier = name;
    var dpr = (root.devicePixelRatio || 1);
    var cap = t.ratio; try { var pm = /[?&]pr=([0-9.]+)/.exec(root.location.search); if (pm) cap = Math.max(1, Math.min(3, parseFloat(pm[1]))); } catch (e) { /* ignore */ }   // ?pr=1 caps the 3D resolution (used for slow test machines)
    r.setPixelRatio(Math.max(1, Math.min(dpr, cap)));
    var on = t.shadows && !(state.software && !state.forced);
    if (r.shadowMap.enabled !== on) { r.shadowMap.enabled = on; if (root.BIM3D && root.BIM3D.env && root.BIM3D.env.lights) { var sun = root.BIM3D.env.lights.key; if (sun) { sun.castShadow = on; if (sun.shadow) { sun.shadow.mapSize.set(t.size, t.size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } } } markDirty(); }
    state.info = { tier: name, pixelRatio: r.getPixelRatio(), shadows: on, gpu: state.gpu, software: state.software, mobile: state.mobile };
    root.BIM3DQualityInfo = state.info;
    try { root.dispatchEvent(new CustomEvent('apx-quality', { detail: state.info })); } catch (e) { /* ignore */ }
  }
  function markDirty() { try { var sc = root.__erpBridge && root.__erpBridge.getState().three.scene; if (sc) sc.traverse(function (o) { if (o.material) { [].concat(o.material).forEach(function (m) { m.needsUpdate = true; }); } }); } catch (e) { /* ignore */ } }

  // Called once from bim3d.js right after the renderer exists. Returns { software } for the rest of the setup.
  function apply(renderer, softwareDetected) {
    state.renderer = renderer; state.gpu = gpuName(renderer); state.mobile = isMobile();
    var want = param(); state.forced = want !== 'auto';
    state.software = !!softwareDetected && want !== 'high' && want !== 'medium';   // a forced tier on a software renderer is allowed (marketing stills); it is just slow
    var start;
    if (want !== 'auto') start = want;
    else if (softwareDetected) start = 'low';
    else if (state.mobile) start = 'medium';
    else start = 'high';
    state.ceiling = want !== 'auto' ? want : (state.mobile ? 'high' : 'high');
    applyTier(start);
    watch(renderer);
    return { software: state.software, tier: start };
  }

  // Frame times are measured while the user moves the camera (the view only draws when something changes).
  function watch(renderer) {
    if (renderer.__apxWatched || state.forced) return; renderer.__apxWatched = true;
    var original = renderer.render.bind(renderer);
    renderer.render = function (scene, camera) {
      var now = root.performance.now(), dt = now - state.last; state.last = now; original(scene, camera);
      if (dt > 4 && dt < 200) { state.samples.push(dt); if (state.samples.length >= 40) review(); }
    };
  }
  function review() {
    var s = state.samples; state.samples = [];
    var avg = s.reduce(function (a, b) { return a + b; }, 0) / s.length, fps = 1000 / avg, i = ORDER.indexOf(state.tier);
    if (fps < 24 && i > 0) { state.okRuns = 0; applyTier(ORDER[i - 1]); }
    else if (fps > 55) { state.okRuns++; if (state.okRuns >= 3 && i < ORDER.indexOf(state.ceiling)) { state.okRuns = 0; applyTier(ORDER[i + 1]); } }
    else state.okRuns = 0;
  }

  // Reflections: a small sky-and-ground scene baked into an environment map on the GPU (PMREM). Works in WebGL2 and WebGL1 with half-float.
  function environment(renderer, scene) {
    try {
      var THREE = root.THREE; if (!THREE || !THREE.PMREMGenerator || scene.environment) return false;
      var es = new THREE.Scene(), g = new THREE.SphereGeometry(50, 24, 16), c = [], pos = g.attributes.position;
      for (var i = 0; i < pos.count; i++) { var y = pos.getY(i) / 50, top = new THREE.Color(0x4f8fdc), hor = new THREE.Color(0xdbe9f7), grd = new THREE.Color(0x77705f), k; var col = y > 0 ? hor.clone().lerp(top, Math.pow(y, 0.6)) : hor.clone().lerp(grd, Math.min(1, -y * 3)); c.push(col.r, col.g, col.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      es.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      var sun = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff4d6 })); sun.position.set(28, 34, 20); es.add(sun);
      var pm = new THREE.PMREMGenerator(renderer); if (pm.compileEquirectangularShader) pm.compileEquirectangularShader();
      scene.environment = pm.fromScene(es, 0.04).texture; pm.dispose(); g.dispose();
      return true;
    } catch (e) { if (root.console) console.warn('3D environment map skipped', e); return false; }
  }

  root.BIM3DQuality = { apply: apply, environment: environment, setTier: function (n) { if (TIERS[n]) { state.forced = true; applyTier(n); } }, tiers: TIERS, info: function () { return state.info; } };
})(typeof self !== 'undefined' ? self : this);
