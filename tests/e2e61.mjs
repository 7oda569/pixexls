import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6r E2E: installable web app + offline shell (manifest, service worker,
// and the app booting with the network off).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile61-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(2500);

// manifest
const manifest = await page.evaluate(async () => {
  const res = await fetch('manifest.webmanifest');
  const json = await res.json();
  return { status: res.status, name: json.name, short: json.short_name, display: json.display, icons: json.icons?.map((i) => i.sizes), start: json.start_url, theme: json.theme_color };
});
check('المانيفست موجود وبيتحمّل', manifest.status === 200 && !!manifest.name, `${manifest.status} · ${manifest.short}`);
check('المانيفست فيه أيقونات ١٩٢ و٥١٢', manifest.icons.includes('192x192') && manifest.icons.includes('512x512'), manifest.icons.join(','));
check('التطبيق قابل للتثبيت (standalone)', manifest.display === 'standalone', manifest.display);

// the icons really load and are square PNGs
const icons = await page.evaluate(async () => {
  const out = [];
  for (const src of ['icons/icon-192.png', 'icons/icon-512.png']) {
    const res = await fetch(src);
    const blob = await res.blob();
    out.push({ src, ok: res.ok, bytes: blob.size, type: blob.type });
  }
  return out;
});
check('الأيقونات موجودة PNG', icons.every((i) => i.ok && /png/.test(i.type) && i.bytes > 300), icons.map((i) => `${i.src}:${i.bytes}`).join(' '));

// service worker registers and takes control
const sw = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.ready.catch(() => null);
  return { supported: 'serviceWorker' in navigator, active: !!reg?.active, state: reg?.active?.state || '' };
});
check('service worker اتسجّل واشتغل', sw.supported && sw.active, sw.state);

const cached = await page.evaluate(async () => {
  const keys = await caches.keys();
  const names = [];
  for (const k of keys) {
    const c = await caches.open(k);
    const reqs = await c.keys();
    names.push({ cache: k, count: reqs.length, hasIndex: reqs.some((r) => /index\.html|\/$/.test(new URL(r.url).pathname)) });
  }
  return names;
});
check('الملفات اتخزنت للعمل أوفلاين', cached.some((c) => c.count >= 5 && c.hasIndex), JSON.stringify(cached));

// offline: the app still boots
await page.setOfflineMode(true);
let offlineOk = false;
let offlineLayers = 0;
try {
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 });
  await wait(2500);
  const state = await page.evaluate(() => ({
    hook: typeof window.__pixexls,
    layers: window.__pixexls?.store?.doc?.layers?.length ?? -1,
    canvas: !!document.getElementById('view')
  }));
  offlineOk = state.hook === 'object' && state.canvas;
  offlineLayers = state.layers;
} catch (err) {
  offlineOk = false;
}
check('التطبيق بيفتح والشبكة مقطوعة', offlineOk, `طبقات: ${offlineLayers}`);
await page.setOfflineMode(false);
await wait(600);

await page.screenshot({ path: '/workspace/pixexls/tests/shots/660-pwa.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
