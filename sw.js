/* 인터넷이 없어도 열리게 앱 파일을 폰에 담아 둔다.
   앱 파일을 고치면 VERSION 숫자를 꼭 올린다. 얼굴 인식 파일(vendor)을 바꿨을 때만 VENDOR 를 올린다. */
const VERSION = 'camera-app-2';
const VENDOR = 'camera-vendor-1';
const FILES = ['./', 'index.html', 'style.css', 'data.js', 'stickers.js', 'face.js', 'seg.js', 'engine.js', 'shots.js', 'app.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('camera-') && k !== VERSION && k !== VENDOR).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const vendor = url.pathname.includes('/vendor/');
  e.respondWith(caches.open(vendor ? VENDOR : VERSION).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(e.request);
    if (vendor && res.status === 200) e.waitUntil(c.put(e.request, res.clone()).catch(() => {}));
    return res;
  }));
});
