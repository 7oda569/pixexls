import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9q E2E: an image can arrive by dropping it on the window or pasting it from the
// clipboard — both used to do nothing — and a wrong file type is still refused.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile112-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(900);

// drop a real 50×30 PNG on the window
const dropped = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  const c = document.createElement('canvas'); c.width = 50; c.height = 30;
  c.getContext('2d').fillStyle = '#22aa55'; c.getContext('2d').fillRect(0, 0, 50, 30);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const file = new File([blob], 'drop.png', { type: 'image/png' });
  const dt = new DataTransfer();
  dt.items.add(file);
  window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 1200));
  const layer = store.doc.layers[store.doc.layers.length - 1];
  return { before, after: store.doc.layers.length, w: layer && layer.w, h: layer && layer.h, name: layer && layer.name, toast: document.getElementById('toast').textContent };
});
check('السحب والإفلات بيضيف الصورة كطبقة', dropped.after === dropped.before + 1, `${dropped.before} → ${dropped.after}`);
check('بمقاسها الصح (50×30)', dropped.w === 50 && dropped.h === 30, `${dropped.w}×${dropped.h}`);
check('وباسم الملف', dropped.name === 'drop', String(dropped.name));
check('وبرسالة استيراد', /اتضافت|imported/i.test(dropped.toast), dropped.toast.slice(0, 24));

// paste an image from the clipboard
const pasted = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  const c = document.createElement('canvas'); c.width = 40; c.height = 40;
  c.getContext('2d').fillStyle = '#aa2255'; c.getContext('2d').fillRect(0, 0, 40, 40);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const file = new File([blob], 'paste.png', { type: 'image/png' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
  window.dispatchEvent(ev);
  await new Promise((r) => setTimeout(r, 1200));
  const layer = store.doc.layers[store.doc.layers.length - 1];
  return { before, after: store.doc.layers.length, w: layer && layer.w, h: layer && layer.h, toast: document.getElementById('toast').textContent };
});
check('اللصق من الحافظة بيضيف الصورة', pasted.after === pasted.before + 1, `${pasted.before} → ${pasted.after}`);
check('وبمقاسها (40×40)', pasted.w === 40 && pasted.h === 40, `${pasted.w}×${pasted.h}`);

// a dropped file that is not an image is refused with a message
const refused = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  const file = new File([new Blob(['hello'], { type: 'text/plain' })], 'notes.txt', { type: 'text/plain' });
  const dt = new DataTransfer();
  dt.items.add(file);
  window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 800));
  return { before, after: store.doc.layers.length, toast: document.getElementById('toast').textContent };
});
check('ملف مش صورة مايدخلش', refused.after === refused.before, `${refused.before} → ${refused.after}`);
check('وبيقول إن التحميل فشل', /فشل|failed/i.test(refused.toast), refused.toast.slice(0, 24));
await page.screenshot({ path: 'tests/shots/1190-drop-paste.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
