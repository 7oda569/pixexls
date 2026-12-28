// Phase 11f E2E: the headline picks a colour that reads on the picture under it.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile124-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const colors = await page.evaluate(async () => {
  const A = await import(new URL('js/ui/sheets/ai-sheet.js', location.href).href + '?t=' + Date.now());
  const make = (r, g, b) => {
    const c = document.createElement('canvas');
    c.width = 200; c.height = 200;
    const x = c.getContext('2d');
    x.fillStyle = `rgb(${r},${g},${b})`;
    x.fillRect(0, 0, 200, 200);
    return c.toDataURL('image/png');
  };
  const box = { x: 0, y: 0, w: 1080, h: 1080 };
  const area = { x: 65, y: 833, w: 950, h: 182 };
  return {
    light: await A.titleColorFor(make(235, 232, 228), area, box),
    dark: await A.titleColorFor(make(24, 26, 30), area, box),
    mid: await A.titleColorFor(make(128, 128, 128), area, box),
    outside: await A.titleColorFor(make(20, 20, 20), { x: 2000, y: 2000, w: 100, h: 100 }, box)
  };
});
check('صورة فاتحة → نص غامق', colors.light === '#141414', colors.light);
check('صورة غامقة → نص أبيض', colors.dark === '#ffffff', colors.dark);
check('رمادي متوسط → نص غامق (أقرأ من الأبيض على الرمادي)', colors.mid === '#141414', colors.mid);
check('منطقة بره الصورة → افتراضي أبيض من غير كسر', colors.outside === '#ffffff', colors.outside);

// end to end: a dark generated image gets white text, a light one gets dark text
const e2e = await page.evaluate(async () => {
  const mk = (r, g, b) => {
    const c = document.createElement('canvas');
    c.width = 400; c.height = 400;
    const x = c.getContext('2d');
    x.fillStyle = `rgb(${r},${g},${b})`;
    x.fillRect(0, 0, 400, 400);
    return c.toDataURL('image/png');
  };
  const img = mk(240, 238, 235);
  const bytesOf = (dataUrl) => {
    const b64 = dataUrl.split(',')[1];
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  };
  const payload = bytesOf(img);
  window.fetch = async () => ({ ok: true, status: 200, blob: async () => new Blob([payload], { type: 'image/png' }) });
  const ui = window.__pixexls.ui;
  ui.openSheet('prompt');
  await new Promise((r) => setTimeout(r, 350));
  const idea = document.querySelector('#pb-idea');
  idea.value = 'عطر على حجر';
  idea.dispatchEvent(new Event('input', { bubbles: true }));
  const product = [...document.querySelectorAll('[data-opt-key="design"]')].find((b) => b.dataset.optVal === 'product');
  product.click();
  document.querySelector('#pb-build').click();
  document.querySelector('#pb-generate').click();
  await new Promise((r) => setTimeout(r, 350));
  document.querySelector('#ai-gen').click();
  await new Promise((r) => setTimeout(r, 1200));
  document.querySelector('#ai-add').click();
  await new Promise((r) => setTimeout(r, 300));
  document.querySelector('#ai-title').click();
  await new Promise((r) => setTimeout(r, 700));
  const texts = window.__pixexls.store.doc.layers.filter((l) => l.type === 'text');
  const last = texts[texts.length - 1];
  return { color: last && last.color, count: texts.length };
});
check('وفي المسار الكامل: صورة فاتحة → عنوان غامق تلقائي', e2e.count === 1 && e2e.color === '#141414', JSON.stringify(e2e));

// a covered picture (op larger than the layer) must still be sampled where the text lands
const covered = await page.evaluate(async () => {
  const A = await import(new URL('js/ui/sheets/ai-sheet.js', location.href).href + '?t=' + Date.now());
  const c = document.createElement('canvas');
  c.width = 400; c.height = 200;
  const x = c.getContext('2d');
  x.fillStyle = '#101010'; x.fillRect(0, 0, 400, 200);
  x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, 200, 200); // left half light
  const src = c.toDataURL('image/png');
  const store = window.__pixexls.store;
  const layer = store.addImageLayer(src, 400, 200, 'cover-test');
  store.coverLayer(layer.id);
  const op = layer.ops.find((o) => o.type === 'image');
  const box = { x: layer.x + op.x, y: layer.y + op.y, w: op.w, h: op.h };
  const doc = store.doc;
  const leftArea = { x: 0, y: doc.height / 2 - 50, w: doc.width * 0.2, h: 100 };
  const rightArea = { x: doc.width * 0.8, y: doc.height / 2 - 50, w: doc.width * 0.2, h: 100 };
  return { left: await A.titleColorFor(src, leftArea, box), right: await A.titleColorFor(src, rightArea, box) };
});
check('بعد التغطية: النص على النص الفاتح غامق', covered.left === '#141414', covered.left);
check('وبعد التغطية: النص على النص الغامق أبيض', covered.right === '#ffffff', covered.right);

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
