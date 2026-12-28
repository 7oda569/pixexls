// Copy-image E2E: the design lands on the clipboard as a PNG, and when the browser has no
// clipboard-image support the panel says so instead of pretending it worked.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile173-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const copied = await page.evaluate(async () => {
  const ui = window.__pixexls.ui;
  const captured = [];
  const realWrite = navigator.clipboard && navigator.clipboard.write ? navigator.clipboard.write.bind(navigator.clipboard) : null;
  if (navigator.clipboard) {
    navigator.clipboard.write = async (items) => {
      const item = items[0];
      const types = item.types ? [...item.types] : [];
      const blob = types.includes('image/png') ? await item.getType('image/png') : null;
      const bytes = blob ? new Uint8Array(await blob.arrayBuffer()) : new Uint8Array();
      captured.push({ types, size: bytes.length, magic: [...bytes.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('') });
    };
  }
  const res = await ui.copyImageToClipboard({ scale: 1 });
  const out = { ok: res.ok, reason: res.reason || '', captured: captured[0] || null, hasApi: !!(navigator.clipboard && window.ClipboardItem) };
  if (realWrite) navigator.clipboard.write = realWrite;
  return out;
});
check('نسخ الصورة بيرجّع نجاح', copied.ok === true, copied.reason);
check('والحافظة استلمت صورة PNG', copied.captured?.types?.includes('image/png') === true, JSON.stringify(copied.captured?.types));
check('الملف PNG حقيقي', copied.captured?.magic === '89504e470d0a1a0a', copied.captured?.magic);
check('وفيه بايتات فعلية', (copied.captured?.size || 0) > 1000, `${copied.captured?.size} بايت`);

const fallback = await page.evaluate(async () => {
  const ui = window.__pixexls.ui;
  const toasts = [];
  const realToast = ui.toast.bind(ui);
  ui.toast = (text, raw) => { toasts.push(String(text)); };
  const savedClipboard = navigator.clipboard;
  const savedItem = window.ClipboardItem;
  try {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    window.ClipboardItem = undefined;
    const res = await ui.copyImageToClipboard({});
    return { ok: res.ok, reason: res.reason, toast: toasts[0] || '' };
  } finally {
    Object.defineProperty(navigator, 'clipboard', { value: savedClipboard, configurable: true });
    window.ClipboardItem = savedItem;
    ui.toast = realToast;
  }
});
check('من غير دعم للحافظة بيرجّع سبب واضح', fallback.ok === false && fallback.reason === 'noClipboardApi', fallback.reason);
check('وبيقول للمستخدم يستخدم تصدير PNG', fallback.toast === 'copyImageUnsupported', fallback.toast);

const ui = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  const btn = document.querySelector('#ex-copy-image');
  const calls = [];
  const real = window.__pixexls.ui.copyImageToClipboard.bind(window.__pixexls.ui);
  window.__pixexls.ui.copyImageToClipboard = async (opts) => { calls.push(opts); return { ok: true }; };
  btn?.click();
  await new Promise((r) => setTimeout(r, 300));
  window.__pixexls.ui.copyImageToClipboard = real;
  return { has: !!btn, label: btn?.textContent?.trim() || '', called: calls.length, opts: calls[0] || null };
});
check('في زرار «انسخ الصورة» في شيت التصدير', ui.has === true, ui.label);
check('والزرار بينادي النسخ بخيارات التصدير', ui.called === 1 && ui.opts && 'scale' in ui.opts, JSON.stringify(ui.opts));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
