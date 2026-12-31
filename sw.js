// Service worker — keeps the app shell on the device so Pixexls opens without a
// network. Code (HTML, JS, CSS) is network-first with the cache as the offline
// fallback: a new release is picked up on the next load instead of waiting for a
// cache version bump. Images and icons stay cache-first (they rarely change).
// Keep VERSION in step with the app version in js/core/status.js (e2e98 checks it).
const VERSION = 'pixexls-0.148.97';
/*precache:start*/
const PRECACHE = ["./js/build/export-job-YXKOX6QZ.js","./js/build/mp4-engine-XTRNLGU7.js","./js/build/first-run-DRGHHF3O.js","./js/build/brief-receiver-OQMFGWQE.js","./js/build/chart-sheet-ILWYA3PC.js","./js/build/consistency-sheet-7PESSSNJ.js","./js/build/a11y-sheet-LOGFV67F.js","./js/build/local-edit-sheet-ATMHEPCS.js","./js/build/app-health-MDF2TVY5.js","./js/build/issue-report-sheet-MXT3KSAZ.js","./js/build/guide-sheet-MHVR23FR.js","./js/build/preview-IL4O2UJ7.js","./js/build/pack3-6DKOPSSI.js","./js/build/chunk-ENWJOIYE.js","./js/build/review-sheet-OCGSJXGM.js","./js/build/approvals-sheet-4O3E46PX.js","./js/build/orchestrator-sheet-SVFVS3CK.js","./js/build/ai-permissions-sheet-DWBJ76HQ.js","./js/build/compare-sheet-SKWKAZE4.js","./js/build/theme-4VXW2S3R.js","./js/build/theme-sheet-C32N2QOD.js","./js/build/chunk-V6TDIHZ3.js","./js/build/bg-model-engine-UFVJLLZF.js","./js/build/ai-permissions-DQYSRN6P.js","./js/build/chunk-7G2EAERL.js","./js/build/pack1-CC2MBXBY.js","./js/build/chunk-CJRWXYY6.js","./js/build/chunk-JA2J4NID.js","./js/build/pack2-CXFY3RS4.js","./js/build/palette-NNOKTCNO.js","./js/build/data-migrations-2QRXPBDV.js","./js/build/pack4-YOIKRLC7.js","./js/build/chunk-IM2R2JOQ.js","./js/build/chunk-LJ52P3FH.js","./js/build/chunk-TVIDMXMH.js","./js/build/chunk-OTA6EHXR.js","./js/build/chunk-JLKWE2YW.js","./js/build/approvals-QOT5AYO6.js","./js/build/chunk-5KHZGTRX.js","./js/build/encode-offthread-SOARS7LZ.js","./js/build/zip-writer-AL3NXTYR.js","./js/build/signature-engine-456VFFTQ.js","./js/build/chunk-BMJKNUAS.js","./js/build/pdf-writer-4XGWOBIC.js","./js/build/psd-writer-T53PDT6A.js","./js/build/svg-writer-W5AB2PCJ.js","./js/build/pdf-text-WB3I7C6V.js","./js/build/export-engine-S7PALY3W.js","./js/build/main.js","./js/build/chunk-5RGCCSHO.js","./js/build/chunk-4ONB327S.js","./js/build/chunk-PJWAQM3P.js","./js/build/chunk-6M3Z5DKU.js","./js/build/chunk-YELSH3ZZ.js","./js/build/chunk-7T3544FA.js","./js/build/chunk-JX7SGF76.js","./js/build/chunk-LIIDMUSB.js","./js/build/chunk-DTFPZ6P6.js","./js/build/chunk-XC7P2HBX.js","./js/build/chunk-7FVENSUD.js","./js/build/chunk-MFYHIJMP.js","./js/build/chunk-QOQE5I4V.js","./js/build/chunk-IKBTCQHM.js","./js/build/chunk-FUOBRBQI.js","./js/build/chunk-W6CIW32F.js","./js/build/chunk-FLYNQ2TN.js","./js/build/chunk-GIWQW3PD.js","./js/build/chunk-DDNTVTPQ.js","./js/build/chunk-H5LMVSUH.js","./js/build/document-engine-OGMZ2VNM.js","./js/build/chunk-FZ5NTXVL.js","./js/build/keyframe-engine-K5SEUNUA.js","./js/build/idb-76TAA5NZ.js","./js/build/video-layer-engine-DEYYZ27D.js","./js/build/scene3d-layer-AW3BJZ7N.js","./js/build/render-engine-C3YKRWJ7.js","./js/build/chunk-3V3B5MB4.js","./js/build/chunk-QKGIKTZT.js","./js/build/chunk-IE7F2M7M.js","./js/build/chunk-JTL2RAAV.js","./js/build/chunk-XAOPQCHJ.js","./js/build/chunk-BFQMWVA6.js","./js/build/chunk-SH45XGLA.js","./js/build/chunk-HNNUFDX7.js","./js/build/watermark-engine-ZVPJXLS7.js","./js/build/chunk-M7AD2PUT.js","./fonts/almarai-400-normal.woff2","./fonts/almarai-700-normal.woff2","./fonts/amiri-400-normal.woff2","./fonts/cairo-400-normal.woff2","./fonts/noto-kufi-arabic-400-normal.woff2","./fonts/reem-kufi-400-normal.woff2","./fonts/tajawal-400-normal.woff2","./fonts/tajawal-700-normal.woff2"];
/*precache:end*/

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
    // The shell first, then every chunk and font this build produced (PRECACHE, written into this file
    // by scripts/preload.mjs). Without the second list, offline only worked while the browser's HTTP
    // cache happened to still hold them.
    await cache.addAll(SHELL);
    // addAll rejects the whole batch if one file 404s, so each one is added on its own.
    await Promise.all((typeof PRECACHE !== 'undefined' ? PRECACHE : []).map((u) => cache.add(u).catch(() => {})));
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

// Skip-waiting handshake (req. 407). The page used to post {type: 'SKIP_WAITING'} while this handler only
// looked for 'pixexls:skip-waiting', so the message was dropped and the reload that followed came back to
// the same old version. Both names are accepted now, and the port answer lets a test prove the handshake.
const SKIP_TYPES = ['pixexls:skip-waiting', 'SKIP_WAITING'];

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  const wantsSkip = typeof type === 'string' && SKIP_TYPES.includes(type);
  if (wantsSkip) self.skipWaiting();
  if (event.ports && event.ports[0]) {
    try { event.ports[0].postMessage({ ok: true, skip: wantsSkip, version: self.__PIX_VERSION || null }); } catch { /* closed port */ }
  }
});
