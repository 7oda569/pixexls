// Multi-image import E2E: pick several photos in one go — each lands as its own layer with its
// own name, and a non-image file in the same selection is skipped instead of breaking the batch.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile163-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const multi = await page.evaluate(() => {
  const input = document.querySelector('input[type=file]');
  return { multiple: !!input?.multiple, accept: input?.accept || '' };
});
check('خانة الملفات بتقبل أكتر من صورة', multi.multiple === true, multi.accept);

const before = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
const input = await page.$('input[type=file]');
await input.uploadFile('/tmp/imp-a.png', '/tmp/imp-b.png', '/tmp/imp-note.txt', '/tmp/imp-c.png');
await page.waitForFunction((n) => window.__pixexls.store.doc.layers.length >= n + 3, { timeout: 15000 }, before).catch(() => {});
await wait(800);

const after = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const layers = s.doc.layers;
  const images = layers.filter((l) => (l.ops || []).some((o) => o.type === 'image'));
  return {
    count: layers.length,
    names: images.map((l) => l.name),
    sizes: images.map((l) => `${l.w}×${l.h}`),
    withImageOp: images.length,
    positions: images.map((l) => `${l.x},${l.y}`)
  };
});
check('تلات صور اتضافوا مرة واحدة', after.count === before + 3, `${before} → ${after.count}`);
check('كل واحدة طبقة صورة حقيقية', after.withImageOp === 3, String(after.withImageOp));
check('الأسماء جاية من أسماء الملفات', after.names.join(',') === 'imp-a,imp-b,imp-c', after.names.join(','));
check('مقاسات مختلفة زي ملفاتها', new Set(after.sizes).size === 3, after.sizes.join(' · '));
check('ملف مش صورة اتخطّى من غير ما يوقف الدفعة', after.count === before + 3, `${after.count} طبقة`);

const single = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const before = s.doc.layers.length;
  return { before };
});
const input2 = await page.$('input[type=file]');
await input2.uploadFile('/tmp/imp-a.png');
await page.waitForFunction((n) => window.__pixexls.store.doc.layers.length >= n + 1, { timeout: 15000 }, single.before).catch(() => {});
await wait(600);
const one = await page.evaluate(() => ({ count: window.__pixexls.store.doc.layers.length }));
check('وملف واحد لسه بيشتغل زي الأول', one.count === single.before + 1, `${single.before} → ${one.count}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
