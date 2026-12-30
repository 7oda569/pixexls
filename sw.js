// Service worker — keeps the app shell on the device so Pixexls opens without a
// network. Code (HTML, JS, CSS) is network-first with the cache as the offline
// fallback: a new release is picked up on the next load instead of waiting for a
// cache version bump. Images and icons stay cache-first (they rarely change).
// Keep VERSION in step with the app version in js/core/status.js (e2e98 checks it).
const VERSION = 'pixexls-0.148.42';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/build/main.js',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // The shell first, then every chunk and font the build produced (precache.json). Without the
    // second list, offline only worked while the browser's HTTP cache happened to still hold them.
    await cache.addAll(SHELL);
    try {
      const extra = await fetch('./precache.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : []));
      // addAll rejects the whole batch if one file 404s, so each one is added on its own.
      await Promise.all(extra.map((u) => cache.add(u).catch(() => {})));
    } catch { /* no manifest: the shell alone still opens the app */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // The OCR engine and its Arabic language data are big and never change: cache-first, so the
  // second run (and any run offline) does not touch the network at all.
  if (url.pathname.includes('/vendor/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }))
    );
    return;
  }
  const isHtml = req.mode === 'navigate' || /\.html?$/.test(url.pathname);
  const isCode = isHtml || /\.(js|mjs|css|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/');
  if (isCode) {
    // `no-cache` = revalidate with the server instead of trusting the HTTP cache. GitHub Pages
    // sends `cache-control: max-age=600`, so without this a returning visitor can run the previous
    // release for ten minutes after a deploy (e2e118).
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    }))
  );
});

// ---------- push + background sync ----------
// A push that arrives while the app is closed still shows up: this handler runs in the
// worker, not the page. The payload is written by the Edge Function (title/body/tag/url).
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (err) { data = { body: event.data ? event.data.text() : '' }; }
  const title = String(data.title || 'Pixexls');
  const body = String(data.body || '');
  const tag = String(data.tag || 'pixexls');
  const target = String(data.url || './');
  event.waitUntil(self.registration.showNotification(title, {
    body,
    tag,
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    dir: 'rtl',
    lang: 'ar',
    data: { url: target }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = all.find((c) => c.url.startsWith(self.registration.scope));
    if (open) { await open.focus(); return; }
    await self.clients.openWindow(target);
  })());
});

// Background sync: the page queues work that needs the network; the browser wakes the
// worker when it has a connection again. Browsers without SyncManager use the page's
// own online event instead — same queue, same flush.
self.addEventListener('sync', (event) => {
  if (event.tag !== 'pixexls-sync') return;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    all.forEach((c) => c.postMessage({ type: 'pixexls:sync', tag: event.tag }));
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'pixexls:skip-waiting') self.skipWaiting();
});
