/* ApexGrid service worker v4.5.22. Makes the app installable and lets the screens open without a connection.
   Pages, scripts, styles, fonts and images: network first, saved copy when offline. /api is NEVER cached. */
const VER = 'apexgrid-4.11.0', CORE = ['/', '/index.html', '/offline.html', '/field.html', '/css/fonts.css', '/css/apx-theme.css', '/fonts/ApexGridNew-Medium.ttf', '/fonts/ApexGridNew-Bold.ttf', '/assets/apexgrid-icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VER).then(c => c.addAll(CORE).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;      // data always goes to the server
  e.respondWith(fetch(r).then(res => { if (res && res.ok) { const copy = res.clone(); caches.open(VER).then(c => c.put(r, copy)); } return res; })
    .catch(() => caches.match(r).then(m => m || (r.mode === 'navigate' ? caches.match('/offline.html') : Response.error()))));
});
