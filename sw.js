// LifePlanner service worker: app shell cached for offline use; data goes through Supabase (queued in the page when offline).
const V = 'lp-v85';
const SHELL = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/app.js', 'js/store.js', 'js/engine.js', 'js/seed.js', 'js/quran.js', 'js/books.js', 'js/learn.js', 'js/assist.js', 'js/shop.js', 'js/study-queue.js','js/study-import.mjs','js/study-library.mjs','js/study-ui.mjs','vendor/pdfjs/pdf.min.mjs','vendor/pdfjs/pdf.worker.min.mjs','content/books/generic-reader.html', 'content/books/masterpass-3-pilot.json', 'content/books/reading-replay.html', 'content/myfoods.json', 'icons/icon-192.png', 'icons/icon-512.png',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(f => c.add(f).catch(() => {})))).then(() => self.skipWaiting())); }); // one missing file never blocks the update
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^lp-v\d+(?:-rt)?$/.test(k) && k !== V && k !== V + '-rt').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.endsWith('supabase.co')) return; // live data never cached here
  const appFile = u.origin === location.origin && !u.pathname.includes('/legacy/');
  // own app files: network first (fresh after each deploy), cache when offline. Legacy pages/data and CDN: cache first.
  e.respondWith(appFile
    ? fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' }).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
    : caches.match(e.request).then(r => r || fetch(e.request).then(n => { if (n.ok || n.type === 'opaque') { const c = n.clone(); caches.open(V + '-rt').then(x => x.put(e.request, c)); } return n; })));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(ws => { const w = ws[0]; return w ? w.focus() : self.clients.openWindow(e.notification.data?.url || './'); })); });
