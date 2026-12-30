/* 4.7.0: left-side tab controls. Adds a Menu button (expand / collapse) and a Sign out button to the nav rail.
   The 14 tab buttons are not touched, so every existing tab script keeps working. */
(function () {
  'use strict';
  function icon(path) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>'; }
  function init() {
    var nav = document.querySelector('body > .nav-tabs');
    if (!nav || nav.querySelector('.nav-toggle')) return;
    var tg = document.createElement('button');
    tg.type = 'button'; tg.className = 'nav-toggle'; tg.title = 'Menu'; tg.setAttribute('aria-label', 'Expand menu'); tg.setAttribute('aria-expanded', 'false');
    tg.innerHTML = icon('M4 6h16M4 12h16M4 18h16') + '<span class="nl">Menu</span>';
    nav.insertBefore(tg, nav.firstChild);
    var out = document.createElement('button');
    out.type = 'button'; out.className = 'nav-signout'; out.title = 'Sign out'; out.setAttribute('aria-label', 'Sign out');
    out.innerHTML = icon('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9') + '<span class="nl">Sign out</span>';
    nav.appendChild(out);
    // section labels (shown when the menu is open; thin dividers when it is closed). Order comes from CSS, so the tab buttons themselves do not move.
    [['Overview', 'g10'], ['Construction', 'g20'], ['Resources', 'g30'], ['Finance', 'g40'], ['Records', 'g50'], ['Admin', 'g60']].forEach(function (g) { var d = document.createElement('div'); d.className = 'nav-group ' + g[1]; d.innerHTML = '<span>' + g[0] + '</span>'; nav.appendChild(d); });
    function set(open) { document.body.classList.toggle('nav-open', open); tg.setAttribute('aria-expanded', String(open)); tg.setAttribute('aria-label', open ? 'Collapse menu' : 'Expand menu'); }
    tg.addEventListener('click', function (e) { e.stopPropagation(); set(!document.body.classList.contains('nav-open')); });
    nav.addEventListener('click', function (e) { if (e.target.closest('.nav-tab')) set(false); });
    document.addEventListener('click', function (e) { if (!nav.contains(e.target)) set(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
    out.addEventListener('click', function () { var b = document.getElementById('tm-logout'); if (b) b.click(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
