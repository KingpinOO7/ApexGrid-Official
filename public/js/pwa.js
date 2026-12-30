/* pwa.js - install-from-browser support (Android Chrome/Edge: install button; iPhone: Add to Home Screen). v4.5.6 */
(function () {
  'use strict';
  var deferred = null, listeners = [];
  var standalone = function () { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; };
  var ios = function () { return /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream; };
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () { /* not fatal */ }); });
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; listeners.forEach(function (f) { f(); }); });
  window.addEventListener('appinstalled', function () { deferred = null; listeners.forEach(function (f) { f(); }); });
  function install() {
    if (standalone()) return Promise.resolve('The app is already installed.');
    if (deferred) { var p = deferred; deferred = null; p.prompt(); return p.userChoice.then(function (c) { return c.outcome === 'accepted' ? 'Installing ApexGrid...' : 'Install cancelled.'; }); }
    if (ios()) return Promise.resolve('On iPhone or iPad: tap the Share button, then "Add to Home Screen".');
    return Promise.resolve(location.protocol === 'http:' && location.hostname !== 'localhost' ? 'Your browser only installs apps from a secure (https) address. Ask the Admin to open ApexGrid over https.' : 'Open the browser menu and choose "Install app" or "Add to Home screen".');
  }
  function bindInstall(btn) {
    if (!btn || standalone()) return;
    var show = function () { btn.hidden = !(deferred || ios()); };
    listeners.push(show); show();
    btn.addEventListener('click', function () { install().then(function (m) { var o = document.getElementById('lg-ok'); if (o) o.textContent = m; }); });
  }
  window.PWA = { install: install, bindInstall: bindInstall, isStandalone: standalone, canInstall: function () { return !!deferred; } };
})();
