import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9m E2E: what "locked" and "hidden" actually mean — deletion refused, hidden not exported.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile108-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(900);

const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const E = await import(new URL('js/engines/export-engine.js', location.href).href);
  store.newDocument({ name: 't', width: 200, height: 200, background: 'transparent' });
  const c = document.createElement('canvas'); c.width = 200; c.height = 200;
  c.getContext('2d').fillStyle = '#ff0000'; c.getContext('2d').fillRect(0, 0, 200, 200);
  const layer = store.addImageLayer(c.toDataURL('image/png'), 200, 200, 'أحمر');
  const red = async () => {
    const img = await E.exportImage(store.doc, 'png', 0.92, { scale: 1, transparent: false });
    const bmp = await createImageBitmap(img.blob);
    const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
    const cx = cv.getContext('2d'); cx.drawImage(bmp, 0, 0);
    const d = cx.getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 80) n++;
    return n;
  };
  await new Promise((r) => setTimeout(r, 400)); // let the image decode
  const visibleRed = await red();
  layer.visible = false;
  const hiddenRed = await red();
  layer.visible = true;
  // locked layer cannot be deleted
  layer.locked = true;
  const before = store.doc.layers.length;
  const del = store.deleteLayer(layer.id);
  const after = store.doc.layers.length;
  layer.locked = false;
  const del2 = store.deleteLayer(layer.id);
  return { visibleRed, hiddenRed, del, before, after, del2, final: store.doc.layers.length };
});
check('الطبقة الظاهرة بتطلع في التصدير', out.visibleRed > 30000, String(out.visibleRed));
check('الطبقة المخفية مابتطلعش في التصدير', out.hiddenRed === 0, String(out.hiddenRed));
check('مسح طبقة مقفولة مرفوض', out.del === false && out.after === out.before, `${out.before} → ${out.after}`);
check('وبعد فك القفل المسح بيشتغل', out.del2 === true && out.final === out.before - 1, String(out.final));
await page.screenshot({ path: 'tests/shots/1150-hidden-locked.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
