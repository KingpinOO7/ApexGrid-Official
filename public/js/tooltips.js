/* tooltips.js - v4.3.0 step 1.1
 * Themed name tooltip for the icon-only menu (and any element with data-tip).
 * Text comes from aria-label, so Arabic follows the i18n layer. Mouse hover and keyboard focus show it, Escape hides it.
 * The slow native title is removed from the menu icons. Visual only: no layout change (position: fixed overlay).
 */
(function () {
  'use strict';
  var SEL = '.nav-tabs .nav-tab, [data-tip]';
  var tip = null, current = null;

  function ensure() {
    if (tip) return tip;
    tip = document.createElement('div');
    tip.id = 'erp-tip'; tip.className = 'erp-tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
    document.body.appendChild(tip);
    return tip;
  }
  function textOf(el) { return el.getAttribute('data-tip') || el.getAttribute('aria-label') || ''; }
  function strip(el) { if (el.hasAttribute('title')) el.removeAttribute('title'); }
  function hide() { if (tip) tip.hidden = true; if (current) current.removeAttribute('aria-describedby'); current = null; }
  function show(el) {
    var t = textOf(el); if (!t) return;
    strip(el);
    var d = ensure(); d.textContent = t; d.hidden = false; current = el; el.setAttribute('aria-describedby', 'erp-tip');
    var r = el.getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight, gap = 10;
    var left = r.left > window.innerWidth / 2 ? r.left - w - gap : r.right + gap;   // rail on the right: open to the left
    left = Math.max(6, Math.min(left, window.innerWidth - w - 6));
    var top = Math.max(6, Math.min(r.top + r.height / 2 - h / 2, window.innerHeight - h - 6));
    d.style.left = left + 'px'; d.style.top = top + 'px';
  }
  function target(e) { return e.target && e.target.closest ? e.target.closest(SEL) : null; }

  document.querySelectorAll(SEL).forEach(strip);
  document.addEventListener('mouseover', function (e) { var el = target(e); if (el) show(el); });
  document.addEventListener('mouseout', function (e) { var el = target(e); if (el && !el.contains(e.relatedTarget)) hide(); });
  document.addEventListener('focusin', function (e) { var el = target(e); if (el && el.matches(':focus-visible')) show(el); });
  document.addEventListener('focusout', function (e) { if (target(e)) hide(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
  document.addEventListener('click', hide, true);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
})();
