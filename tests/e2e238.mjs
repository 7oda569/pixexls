// Mobile canvas + text inside its box. The audit found the design clipped on a 390x844 phone, a
// dead "fit" button, and long mixed text overlapping itself outside its layer.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(900);

// A poster-sized document: the case that was clipped.
const mobile = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.resizeCanvas(1080, 1350);
  await new Promise((r) => setTimeout(r, 400));
  window.__pixexls.view?.ensureVisible?.();
  await new Promise((r) => setTimeout(r, 300));
  const stage = document.querySelector('.stage') || document.querySelector('#stage') || document.querySelector('.canvas-stage');
  const wrap = document.querySelector('.wrap') || document.querySelector('#canvas-wrap');
  const sr = stage.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
  return {
    zoom: Math.round(store.view.zoom * 1000) / 1000,
    stage: { w: Math.round(sr.width), h: Math.round(sr.height), left: Math.round(sr.left), top: Math.round(sr.top) },
    wrap: { w: Math.round(wr.width), h: Math.round(wr.height), left: Math.round(wr.left), top: Math.round(wr.top), right: Math.round(wr.right), bottom: Math.round(wr.bottom) },
    inside: wr.left >= sr.left - 2 && wr.right <= sr.right + 2 && wr.top >= sr.top - 2 && wr.bottom <= sr.bottom + 2
  };
});
check('التصميم كله داخل الشاشة على موبايل ٣٩٠×٨٤٤', mobile.inside, `${mobile.wrap.w}×${mobile.wrap.h} جوه ${mobile.stage.w}×${mobile.stage.h} · zoom ${mobile.zoom}`);

// Zoom in hard, then press fit: it must come back, not stay dead.
const fit = await page.evaluate(async () => {
  const { store, view } = window.__pixexls;
  store.view.zoom = 1.4;
  store.view.panX = 200; store.view.panY = 120;
  view.applyTransform();
  await new Promise((r) => setTimeout(r, 200));
  const zoomed = store.view.zoom;
  const btn = document.querySelector('#btn-zoom-fit') || document.querySelector('#btn-zoom-fit-2');
  btn?.click();
  await new Promise((r) => setTimeout(r, 400));
  const stage = document.querySelector('.stage') || document.querySelector('#stage') || document.querySelector('.canvas-stage');
  const wrap = document.querySelector('.wrap') || document.querySelector('#canvas-wrap');
  const sr = stage.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
  return {
    hadButton: !!btn, zoomed, after: Math.round(store.view.zoom * 1000) / 1000,
    inside: wr.left >= sr.left - 2 && wr.right <= sr.right + 2 && wr.top >= sr.top - 2 && wr.bottom <= sr.bottom + 2
  };
});
check('زرار «ملاءمة» شغال على الموبايل', fit.hadButton && fit.after < fit.zoomed && fit.inside, `${fit.zoomed} → ${fit.after} · جوه=${fit.inside}`);

// Long mixed Arabic + Latin + digits at poster size must stay inside its own box.
const text = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const te = await import(new URL('js/engines/text-engine.js', document.baseURI).href);
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  store.resizeCanvas(1080, 1350);
  const l = store.addLayer('text', { name: 'بوستر' });
  store.updateLayer(l.id, {
    x: 60, y: 60, w: 900, h: 300, text: 'مرحبا 2026 إعلان جديد ١٢٣ ج.م 1,250\nسطر تاني طويل جدًا عشان نجرّب اللف والتراكب\nوسطر تالت', size: 96, color: '#FF3B30'
  }, { label: 'poster-text', coalesce: false });
  const layer = store.doc.layers.find((x) => x.id === l.id);
  const layout = te.layoutRich(layer);
  const heights = layout.lines.map((x) => Math.round(x.height));
  const total = heights.reduce((a, b) => a + b, 0);
  // paint the layer alone on a white canvas and look for red pixels outside its box
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1350;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1080, 1350);
  ctx.save(); ctx.translate(layer.x, layer.y);
  te.drawRichText(ctx, layer);
  ctx.restore();
  const data = ctx.getImageData(0, 0, 1080, 1350).data;
  let outside = 0;
  for (let y = 0; y < 1350; y += 2) {
    for (let x = 0; x < 1080; x += 2) {
      const i = (y * 1080 + x) * 4;
      const ink = data[i] < 200 || data[i + 1] < 200 || data[i + 2] < 200; // any non-white pixel
      if (!ink) continue;
      const inside = x >= layer.x && x <= layer.x + layer.w && y >= layer.y && y <= layer.y + layer.h;
      if (!inside) outside += 1;
    }
  }
  // Where does the painted text actually start and end vertically?
  let top = -1, bottom = -1;
  for (let y = 0; y < 1350; y += 1) {
    let hit = false;
    for (let x = layer.x; x < layer.x + layer.w; x += 3) {
      const i = (y * 1080 + x) * 4;
      if (data[i] < 200 || data[i + 1] < 200 || data[i + 2] < 200) { hit = true; break; }
    }
    if (hit) { if (top === -1) top = y; bottom = y; }
  }
  return { lines: layout.lines.length, heights, total, boxH: layer.h, outside, painted: { top, bottom, height: bottom - top } };
});
check('كل سطر له ارتفاع حقيقي (مفيش سطور متراكبة)', text.heights.every((h) => h > 20) && new Set(text.heights).size <= 2, `ارتفاعات ${text.heights.join(',')}`);
check('النص الطويل بيتصغّر جوه صندوقه بدل ما يتقص', text.painted.height > 0 && text.painted.height <= text.boxH && text.painted.bottom <= 60 + text.boxH, `مرسوم ${text.painted.height}px جوه صندوق ${text.boxH}px`);
check('مفيش بكسل نص بره صندوق الطبقة', text.outside === 0, `${text.outside} بكسل بره · ${text.lines} سطر · إجمالي ${text.total}px في صندوق ${text.boxH}px`);

await page.screenshot({ path: '/tmp/e2e238-mobile.png' });
if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
