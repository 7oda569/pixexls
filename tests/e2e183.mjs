// Click-to-select E2E: with the move tool, clicking a shape picks the layer that has pixels under
// the cursor — top of the stack first — and a transparent corner of the same box does not count.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile183-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(700);

const hitTest = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const mk = (color, w = 200, h = 200) => {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    return cv.toDataURL('image/png');
  };
  const bottom = s.addImageLayer(mk('#3366ff'), 200, 200, 'تحت');
  s.updateLayer(bottom.id, { x: 100, y: 100 }, { coalesce: false });
  const top = s.addImageLayer(mk('#ff6633'), 100, 100, 'فوق');
  s.updateLayer(top.id, { x: 150, y: 150 }, { coalesce: false });
  // a layer with a transparent corner: ink only in its right half
  const corner = document.createElement('canvas');
  corner.width = 200; corner.height = 200;
  const cg = corner.getContext('2d');
  cg.fillStyle = '#22cc88'; cg.fillRect(100, 0, 100, 200);
  const half = s.addImageLayer(corner.toDataURL('image/png'), 200, 200, 'نص');
  s.updateLayer(half.id, { x: 500, y: 100 }, { coalesce: false });
  await new Promise((r) => setTimeout(r, 500));
  const at = (x, y) => (s.layerAtPoint({ x, y }) || {}).name || null;
  return {
    onTop: at(180, 180),
    onlyBottom: at(120, 120),
    empty: at(900, 900),
    halfLeft: at(520, 150),
    halfRight: at(620, 150),
    order: s.doc.layers.map((l) => l.name)
  };
});
check('الضغط على المنطقة المشتركة بياخد الطبقة العليا', hitTest.onTop === 'فوق', String(hitTest.onTop));
check('وبره الطبقة العليا بياخد اللي تحتها', hitTest.onlyBottom === 'تحت', String(hitTest.onlyBottom));
check('فوق الفراغ مفيش حاجة', hitTest.empty === null, String(hitTest.empty));
check('الجزء الشفاف من الصندوق ما بيتحسبش', hitTest.halfLeft === null && hitTest.halfRight === 'نص', `${hitTest.halfLeft} · ${hitTest.halfRight}`);

const click = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.setTool('move');
  s.setActiveLayer(s.doc.layers.find((l) => l.name === 'تحت').id);
  const before = s.active.name;
  // click the point that only the top layer covers, through the real canvas
  const view = s.view;
  const stage = document.querySelector('#stage') || document.querySelector('.stage');
  const rect = stage.getBoundingClientRect();
  const toClient = (x, y) => ({ clientX: rect.left + x * view.zoom + view.panX, clientY: rect.top + y * view.zoom + view.panY });
  const p1 = toClient(180, 180);
  stage.dispatchEvent(new PointerEvent('pointerdown', { ...p1, bubbles: true, pointerId: 11, isPrimary: true }));
  stage.dispatchEvent(new PointerEvent('pointerup', { ...p1, bubbles: true, pointerId: 11, isPrimary: true }));
  await new Promise((r) => setTimeout(r, 250));
  const after = s.active.name;
  const p2 = toClient(120, 120);
  stage.dispatchEvent(new PointerEvent('pointerdown', { ...p2, bubbles: true, pointerId: 12, isPrimary: true }));
  stage.dispatchEvent(new PointerEvent('pointerup', { ...p2, bubbles: true, pointerId: 12, isPrimary: true }));
  await new Promise((r) => setTimeout(r, 250));
  const afterSecond = s.active.name;
  return { before, after, afterSecond, zoom: view.zoom };
});
check('الضغط على الكانفس بيغيّر الطبقة النشطة', click.before === 'تحت' && click.after === 'فوق', `${click.before} → ${click.after}`);
check('والضغط في مكان تاني بيختار الطبقة اللي هناك', click.afterSecond === 'تحت', String(click.afterSecond));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
