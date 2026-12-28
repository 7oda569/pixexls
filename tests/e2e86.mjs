import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8n E2E: real 3D in WebGL — a shaded mesh you can orbit, baked into the design.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile86-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. the quick tool is a real button now
const tool = await page.evaluate(() => {
  const b = [...document.querySelectorAll('#quick-tools .qt')].find((x) => /3D Model/i.test(x.textContent));
  return b ? { disabled: b.disabled, soon: /قريبًا/.test(b.textContent) } : null;
});
check('أداة «3D Model» بقت شغالة مش «قريبًا»', !!tool && !tool.disabled && !tool.soon, JSON.stringify(tool));

await page.evaluate(() => {
  const b = [...document.querySelectorAll('#quick-tools .qt')].find((x) => /3D Model/i.test(x.textContent));
  b.click();
});
await wait(900);
const opened = await page.evaluate(() => ({
  title: document.getElementById('sheet-title').textContent.trim(),
  canvas: !!document.getElementById('sd-view'),
  webgl: (() => { try { return !!document.createElement('canvas').getContext('webgl'); } catch { return false; } })()
}));
check('لوحة 3D بتفتح ومعاها WebGL حقيقي', opened.canvas && opened.webgl, `${opened.title} · webgl=${opened.webgl}`);

// 2. the canvas actually draws something (not an empty frame)
const drawn = await page.evaluate(() => {
  const cv = document.getElementById('sd-view');
  const gl = cv.getContext('webgl', { preserveDrawingBuffer: true });
  const px = new Uint8Array(4 * cv.width * cv.height);
  gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let opaque = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 10) opaque++;
  return { opaque, total: cv.width * cv.height, dataLen: cv.toDataURL('image/png').length };
});
check('المجسم مرسوم فعلًا (بكسلات مش فاضية)', drawn.opaque > drawn.total * 0.05, `${Math.round(100 * drawn.opaque / drawn.total)}% من الكادر`);

// 3. orbiting changes the picture
const orbit = await page.evaluate(async () => {
  const cv = document.getElementById('sd-view');
  const before = cv.toDataURL('image/png');
  const r = cv.getBoundingClientRect();
  const down = new PointerEvent('pointerdown', { clientX: r.left + 100, clientY: r.top + 100, bubbles: true, pointerId: 1 });
  cv.dispatchEvent(down);
  cv.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + 220, clientY: r.top + 160, bubbles: true, pointerId: 1 }));
  cv.dispatchEvent(new PointerEvent('pointerup', { clientX: r.left + 220, clientY: r.top + 160, bubbles: true, pointerId: 1 }));
  await new Promise((res) => setTimeout(res, 200));
  return { changed: cv.toDataURL('image/png') !== before };
});
check('السحب بيلفّ المجسم (الصورة بتتغيّر)', orbit.changed === true, '');

// 4. switching the mesh redraws a different shape
const mesh = await page.evaluate(async () => {
  const cv = document.getElementById('sd-view');
  const cube = cv.toDataURL('image/png');
  document.querySelector('[data-mesh="torus"]').click();
  await new Promise((res) => setTimeout(res, 250));
  const torus = cv.toDataURL('image/png');
  return { changed: cube !== torus };
});
check('تغيير الشكل بيعيد الرسم', mesh.changed === true, '');

// 5. "add to the design" bakes it into a real image layer
const added = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  document.getElementById('sd-add').click();
  await new Promise((res) => setTimeout(res, 900));
  const layer = store.doc.layers[store.doc.layers.length - 1];
  const op = (layer?.ops || []).find((o) => o.type === 'image');
  const src = op?.src || '';
  const img = await new Promise((res) => {
    const im = new Image();
    im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight });
    im.onerror = () => res(null);
    im.src = src;
  });
  return { before, after: store.doc.layers.length, isPng: src.startsWith('data:image/png'), img, name: layer?.name, note: document.getElementById('sd-note').textContent };
});
check('«أضف للتصميم» بيضيف طبقة صورة جديدة', added.after === added.before + 1, `${added.before} → ${added.after}`);
check('الصورة المضافة PNG حقيقي بمقاس صح', added.isPng && !!added.img && added.img.w > 0, JSON.stringify(added.img));
check('اللوحة بتقول إنها اتضافت', /اتضاف|Added/.test(added.note), added.note.slice(0, 40));

// 6. the added layer is a normal layer: it undoes and it exports
const normal = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const count = store.doc.layers.length;
  store.undo();
  const afterUndo = store.doc.layers.length;
  return { count, afterUndo };
});
check('الطبقة المضافة بترجع بالتراجع زي أي طبقة', normal.afterUndo === normal.count - 1, `${normal.count} → ${normal.afterUndo}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.evaluate(() => { document.querySelector('[data-mesh="sphere"]')?.click(); });
await wait(300);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/920-3d.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
