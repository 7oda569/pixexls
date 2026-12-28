// Phase 11h E2E: a generated picture can fill the canvas instead of floating with margins.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile126-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const cover = await page.evaluate(async () => {
  const mk = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#808080';
    x.fillRect(0, 0, w, h);
    return c.toDataURL('image/png');
  };
  const store = window.__pixexls.store;
  const doc = store.doc;
  const before = { w: doc.width, h: doc.height };
  const wide = store.addImageLayer(mk(1600, 900), 1600, 900, 'wide');
  const fit = { x: wide.x, y: wide.y, w: wide.w, h: wide.h };
  const r1 = store.coverLayer(wide.id);
  const op1 = wide.ops.find((o) => o.type === 'image');
  const after1 = { x: op1.x, y: op1.y, w: op1.w, h: op1.h, lw: wide.w, lh: wide.h, lx: wide.x, ly: wide.y };
  // a text layer cannot be covered
  const txt = store.addLayer('text', { text: 'x' });
  const r2 = store.coverLayer(txt.id);
  return { before, fit, r1, after1, r2 };
});
check('الصورة العريضة بتتحط جوه التصميم الأول (فيها هوامش فوق وتحت)', cover.fit.w <= cover.before.w && cover.fit.h < cover.before.h && cover.fit.y > 0, JSON.stringify(cover.fit));
check('«خليها خلفية» بتكبر الصورة تغطي العرض والارتفاع', cover.r1.ok === true && cover.after1.w >= cover.before.w && cover.after1.h >= cover.before.h, JSON.stringify(cover.after1));
check('ومركزة (الفراغ متساوي على الجانبين)', Math.abs(cover.after1.x * 2 + cover.after1.w - cover.before.w) <= 2 && Math.abs(cover.after1.y * 2 + cover.after1.h - cover.before.h) <= 2, `${cover.after1.x}/${cover.after1.y}`);
check('والطبقة بقت بمقاس التصميم نفسه', cover.after1.lw === cover.before.w && cover.after1.lh === cover.before.h && cover.after1.lx === 0 && cover.after1.ly === 0, `${cover.after1.lw}×${cover.after1.lh} @${cover.after1.lx},${cover.after1.ly}`);
check('والنسبة محفوظة (مفيش تمطيط)', Math.abs((cover.after1.w / cover.after1.h) - (1600 / 900)) < 0.01, String((cover.after1.w / cover.after1.h).toFixed(3)));
check('طبقة نص مابتتغطاش — بترجع رفض صريح', cover.r2.ok === false && cover.r2.reason === 'noImage', JSON.stringify(cover.r2));

// through the panel, with a real generated (stubbed) image
const flow = await page.evaluate(async () => {
  const bytes = new Uint8Array([255, 216, 255, 0]);
  window.fetch = async () => ({ ok: true, status: 200, blob: async () => new Blob([bytes], { type: 'image/jpeg' }) });
  window.__pixexls.ui.openSheet('ai');
  await new Promise((r) => setTimeout(r, 400));
  const before = document.querySelector('#ai-cover').hidden;
  document.querySelector('#ai-prompt').value = 'a cup of coffee';
  document.querySelector('#ai-gen').click();
  await new Promise((r) => setTimeout(r, 900));
  const visible = !document.querySelector('#ai-cover').hidden;
  document.querySelector('#ai-add').click();
  await new Promise((r) => setTimeout(r, 300));
  document.querySelector('#ai-cover').click();
  await new Promise((r) => setTimeout(r, 300));
  const store = window.__pixexls.store;
  const layers = store.doc.layers;
  const last = [...layers].reverse().find((l) => l.type === 'raster' && l.ops?.some((o) => o.type === 'image'));
  return { before, visible, doc: { w: store.doc.width, h: store.doc.height }, last: last ? { w: last.w, h: last.h, x: last.x, y: last.y } : null, note: (document.querySelector('#ai-note') || {}).textContent || '' };
});
check('الزرار مخفي قبل التوليد وظاهر بعده', flow.before === true && flow.visible === true, `${flow.before}/${flow.visible}`);
check('وبعد الضغط الصورة بقت على مقاس التصميم', flow.last && flow.last.w === flow.doc.w && flow.last.h === flow.doc.h && flow.last.x === 0 && flow.last.y === 0, JSON.stringify(flow.last));
check('واللوحة بتقول اللي حصل', /خلفية كاملة/.test(flow.note), flow.note.slice(0, 40));

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
