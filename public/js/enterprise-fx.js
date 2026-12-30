/* enterprise-fx.js - v4.1.0
 * One-time boot-up sequence after sign-in and the reverse sequence on sign-out.
 * Visual only: it never reads or writes ERP data. Skipped for prefers-reduced-motion and for ?fx=0.
 *
 *  Boot (once per login session, flag in sessionStorage so tab/floor switches never replay it)
 *    0.0 - 0.5 s  obsidian screen, vertical electric-blue light sweep
 *    0.5 - 1.3 s  centre viewport scales 0.92 -> 1, side/bottom panels slide in
 *    1.3 - 2.1 s  rings, bars and charts grow from 0 to their live values
 *  Sign-out (1.1 s)  charts power down, panels tuck behind the centre viewport, then the normal sign-out runs.
 */
(function () {
  'use strict';
  var KEY = 'erp_boot_done';
  var root = document.documentElement;
  var reduce = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || /[?&]fx=0\b/.test(location.search);
  var T = { sweep: 500, slide: 800, grow: 800, leave: 1100 };

  function getFlag() { try { return sessionStorage.getItem(KEY); } catch (e) { return null; } }
  function setFlag() { try { sessionStorage.setItem(KEY, '1'); } catch (e) { /* private mode */ } }
  function clearFlag() { try { sessionStorage.removeItem(KEY); } catch (e) { /* private mode */ } }
  window.ERPFx = { clearBootFlag: clearFlag };

  var ease = function (k) { return 1 - Math.pow(1 - k, 3); };
  var tick = window.requestAnimationFrame ? function (f) { requestAnimationFrame(f); } : function (f) { setTimeout(f, 16); };

  /* ---- SVG rings (stroke-dasharray arcs) and their big numbers ---- */
  function ringTargets() {
    var out = [];
    document.querySelectorAll('#cockpit svg circle[stroke-dasharray]').forEach(function (c) {
      var m = /^([\d.]+)[ ,]+([\d.]+)$/.exec((c.getAttribute('stroke-dasharray') || '').trim());
      if (m) out.push({ el: c, on: parseFloat(m[1]), off: parseFloat(m[2]), orig: c.getAttribute('stroke-dasharray') });
    });
    var nums = [];
    document.querySelectorAll('#ck-ring svg text, #ck-workforce svg text').forEach(function (t) {
      var m = /^(\d+)(%?)$/.exec((t.textContent || '').trim());
      if (m) nums.push({ el: t, v: parseInt(m[1], 10), suf: m[2], orig: t.textContent });
    });
    return { rings: out, nums: nums };
  }
  function tween(ms, from, to, done) {
    var t = ringTargets(), t0 = performance.now();
    (function step(now) {
      var k = Math.min(1, (now - t0) / ms), e = from + (to - from) * ease(k);
      t.rings.forEach(function (r) { var a = r.on * e; r.el.setAttribute('stroke-dasharray', a.toFixed(2) + ' ' + (r.off + r.on - a).toFixed(2)); });
      t.nums.forEach(function (n) { n.el.textContent = Math.round(n.v * e) + n.suf; });
      if (k < 1) tick(step);
      else { t.rings.forEach(function (r) { r.el.setAttribute('stroke-dasharray', to ? r.orig : '0 ' + (r.on + r.off)); }); t.nums.forEach(function (n) { n.el.textContent = to ? n.orig : '0' + n.suf; }); if (done) done(); }
    })(t0);
  }

  function overlay(cls) { var d = document.createElement('div'); d.className = cls; d.setAttribute('aria-hidden', 'true'); document.body.appendChild(d); return d; }

  /* ---- boot ---- */
  var started = false;
  function boot() {
    if (started) return; started = true;
    setFlag();
    var sweep = overlay('erp-fx-sweep');
    setTimeout(function () {                       // 0.5 s: panels in
      root.classList.add('erp-fx-in'); root.classList.remove('erp-pre');
      if (window.__erpRenderAll) try { window.__erpRenderAll(); } catch (e) { /* ignore */ }
      sweep.remove();
    }, T.sweep);
    setTimeout(function () {                       // 1.3 s: charts grow from 0
      root.classList.add('erp-fx-grow');
      tween(T.grow, 0, 1);
    }, T.sweep + T.slide);
    setTimeout(function () {                       // 2.1 s: clean up
      root.classList.remove('erp-fx-in', 'erp-fx-grow');
    }, T.sweep + T.slide + T.grow + 60);
  }
  function waitForApp(n) {
    if (document.getElementById('erp-login')) return;           // sign-in screen is showing: nothing to boot
    if (window.__erpBooted && window.ERPCockpit && document.querySelector('#ck-ring svg')) { boot(); return; }
    if (n > 200) { root.classList.remove('erp-pre'); return; }   // failsafe after ~10 s: never leave the UI hidden
    setTimeout(function () { waitForApp(n + 1); }, 50);
  }
  if (reduce) { root.classList.remove('erp-pre'); setFlag(); }
  else if (!getFlag()) { root.classList.add('erp-pre'); waitForApp(0); }
  else root.classList.remove('erp-pre');

  /* ---- reverse on sign-out ---- */
  var leaving = false, bypass = false;
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-out]');
    if (!b || bypass) return;
    clearFlag();
    if (reduce || leaving) return;
    leaving = true;
    e.preventDefault(); e.stopImmediatePropagation();
    var form = b.closest('form'), dlg = form && form.parentElement; if (dlg && dlg !== document.body) dlg.hidden = true;   // tuck the user menu away
    root.classList.add('erp-leave');
    tween(420, 1, 0);
    overlay('erp-fx-dark');
    setTimeout(function () { bypass = true; b.click(); }, T.leave);
  }, true);
})();
