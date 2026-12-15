// عامل الخدمة: يحفظ نسخة من الأداة لتعمل دون إنترنت، ويجلب التحديثات في الخلفية
const V = 'lj-20261215070522';
const CORE = ['./', './index.html', './sync.js', './supabase.js', './config.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // طلبات Supabase تمر مباشرة
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('./index.html') : null);
    const net = fetch(req).then(r => { if (r.ok && url.pathname.indexOf('sw.js') < 0) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
