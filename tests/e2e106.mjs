// Phase 9k E2E: importing from the device — a real image lands as a layer, and a
// broken or unsupported file is refused with a message instead of a silent nothing.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile106-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(800);

// a real 64×48 PNG, produced by the browser itself so the bytes are genuine
const b64 = await page.evaluate(() => {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 48;
  const x = c.getContext('2d');
  x.fillStyle = '#e8b464'; x.fillRect(0, 0, 64, 48);
  x.fillStyle = '#3b2a1a'; x.fillRect(10, 10, 20, 20);
  return c.toDataURL('image/png').split(',')[1];
});
fs.writeFileSync('/tmp/px-import-ok.png', Buffer.from(b64, 'base64'));
fs.writeFileSync('/tmp/px-import-broken.png', Buffer.from('this is not a png at all'));
fs.writeFileSync('/tmp/px-import-gif.gif', Buffer.from('GIF89a broken'));

const fileInput = await page.$('input[type=file]');
const before = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
await fileInput.uploadFile('/tmp/px-import-ok.png');
await wait(1400);
const afterOk = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const img = store.doc.layers.filter((l) => l.type === 'raster').pop();
  return { layers: store.doc.layers.length, w: img?.w, h: img?.h, name: img?.name, toast: document.getElementById('toast').textContent };
});
check('صورة من الجهاز بتدخل كطبقة', afterOk.layers === before + 1, `${before} → ${afterOk.layers}`);
check('بمقاسها الحقيقي 64×48', afterOk.w === 64 && afterOk.h === 48, `${afterOk.w}×${afterOk.h}`);
check('وباسم الملف', afterOk.name === 'px-import-ok', String(afterOk.name));
check('وبيظهر رسالة استيراد', /استورد|imported|اتضافت/i.test(afterOk.toast), afterOk.toast.slice(0, 30));

// a file that claims to be a PNG but is not: refused, nothing added
const input2 = await page.$('input[type=file]');
await input2.uploadFile('/tmp/px-import-broken.png');
await wait(1400);
const afterBroken = await page.evaluate(() => ({
  layers: window.__pixexls.store.doc.layers.length,
  toast: document.getElementById('toast').textContent
}));
check('ملف صورة تالف بيترفض', afterBroken.layers === afterOk.layers, `${afterBroken.layers}`);
check('وبيقول إن التحميل فشل', /فشل|failed|مش/i.test(afterBroken.toast), afterBroken.toast.slice(0, 30));

// an unsupported type is refused by its type before anything is read
const input3 = await page.$('input[type=file]');
await input3.uploadFile('/tmp/px-import-gif.gif');
await wait(1000);
const afterGif = await page.evaluate(() => ({
  layers: window.__pixexls.store.doc.layers.length,
  toast: document.getElementById('toast').textContent
}));
check('نوع مش مدعوم (GIF) مايدخلش', afterGif.layers === afterOk.layers, `${afterGif.layers}`);
await page.screenshot({ path: 'tests/shots/1130-import.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
