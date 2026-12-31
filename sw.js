// NFOPD service worker: makes the site installable and lets it open offline.
// The page is fetched fresh when there's a good connection (every deploy shows up at once);
// the cached copy is the fallback when it's slow or gone. Forecast data is not cached here: the app keeps its own
// copy in the browser and falls back to it for up to three days.
const V = 'nfopd-shell-v4';
const SHELL = ['/', '/manifest.webmanifest', '/favicon.ico', '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nfopd-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const save = (key, res) => caches.open(V).then(c => c.put(key, res)).catch(() => {});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // The map library comes from a CDN; keep a copy so the map still draws offline.
  if (url.hostname === 'cdnjs.cloudflare.com') {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok || r.type === 'opaque') save(req, r.clone()); return r; })));
    return;
  }
  if (url.origin !== self.location.origin || url.pathname.startsWith('/_vercel/')) return;
  // Offline, tell the app its data proxy is "up" so it shows the forecasts it saved earlier instead of an empty page.
  if (url.pathname === '/proxy/health') {
    e.respondWith(fetch(req).catch(() => new Response('ok', { headers: { 'Content-Type': 'text/plain' } })));
    return;
  }
  if (url.pathname.startsWith('/proxy') || url.pathname.startsWith('/api/')) return; // live data: network only
  if (req.mode === 'navigate') {
    const key = ['/compare', '/methods'].includes(url.pathname) ? url.pathname : '/';
    const known = key !== '/' || url.pathname === '/' || url.pathname === '/index.html';
    // On a very slow connection the saved page opens after 4 seconds; the new one is still fetched and kept for next time.
    const net = fetch(req).then(r => { if (r.ok && known) save(key, r.clone()); return r; }), copy = () => caches.match(key).then(hit => hit || caches.match('/'));
    e.waitUntil(net.catch(() => {}));
    e.respondWith(Promise.race([net, new Promise(res => setTimeout(res, 4000)).then(copy).then(hit => hit || net)]).catch(copy));
    return;
  }
  // Icons and the manifest: answer from the cache, refresh in the background.
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) save(req, r.clone()); return r; });
    return hit || net;
  }));
});

// Powder alerts, sent by api/_push.js as { title, body, url, tag }.
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch { /* still show something: browsers require a notification for every push */ }
  e.waitUntil(self.registration.showNotification(m.title || 'NFOPD', { body: m.body || 'New snow at one of your favorites.', tag: m.tag, icon: '/icons/icon-192.png', data: { url: m.url || '/' } }));
});
// A tap opens the resort, in the window that's already open when there is one.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async ws => {
    const w = ws[0]; if (!w) return self.clients.openWindow(url);
    await w.focus().catch(() => {});
    return w.navigate(url).catch(() => self.clients.openWindow(url));
  }));
});
