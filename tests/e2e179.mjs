// Expand-canvas E2E: a margin grows the canvas on every side while the artwork stays exactly where
// it was, it is one undo step, and silly margins are refused with a reason.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile179-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const grown = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const a = s.addLayer('text');
  s.updateLayer(a.id, { name: 'عنوان', x: 100, y: 200 }, { coalesce: false });
  const before = { w: s.doc.width, h: s.doc.height, x: a.x, y: a.y };
  const res = s.expandCanvas(40);
  const layer = s.doc.layers.find((l) => l.id === a.id);
  const after = { w: s.doc.width, h: s.doc.height, x: layer.x, y: layer.y };
  s.undo();
  const undone = { w: s.doc.width, h: s.doc.height, x: s.doc.layers.find((l) => l.id === a.id).x };
  const zero = s.expandCanvas(0);
  const huge = s.expandCanvas(5000);
  return { before, res, after, undone, zeroReason: zero.reason, hugeReason: huge.reason };
});
check('التوسيع نجح', grown.res.ok === true, JSON.stringify(grown.res));
check('العرض والطول زادوا ٨٠ (٤٠ من كل ناحية)', grown.after.w === grown.before.w + 80 && grown.after.h === grown.before.h + 80, `${grown.before.w}×${grown.before.h} → ${grown.after.w}×${grown.after.h}`);
check('والطبقة اتحركت ٤٠ (الرسم في مكانه على الشاشة)', grown.after.x === grown.before.x + 40 && grown.after.y === grown.before.y + 40, `${grown.before.x},${grown.before.y} → ${grown.after.x},${grown.after.y}`);
check('التراجع رجّع المقاس والمكان', grown.undone.w === grown.before.w && grown.undone.x === grown.before.x, `${grown.undone.w} · ${grown.undone.x}`);
check('هامش صفر بيرفض بسبب واضح', grown.zeroReason === 'noMargin', grown.zeroReason);
check('هامش خرافي بيرفض بسبب واضح', grown.hugeReason === 'tooBig', grown.hugeReason);

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const toasts = [];
  s.bus.on('toast', (m) => toasts.push(String(m)));
  window.__pixexls.ui.openSheet('doc');
  await new Promise((r) => setTimeout(r, 600));
  const input = document.querySelector('#doc-margin');
  const btn = document.querySelector('#doc-expand');
  if (!input || !btn) return { has: false };
  const before = { w: s.doc.width, h: s.doc.height };
  input.value = '25';
  btn.click();
  await new Promise((r) => setTimeout(r, 300));
  return { has: true, label: btn.textContent.trim(), before, after: { w: s.doc.width, h: s.doc.height }, toast: toasts[toasts.length - 1] || '' };
});
check('في خانة هامش وزرار توسيع', ui.has === true, `${ui.label}`);
check('والهامش ٢٥ بيوسّع ٥٠', ui.after.w === ui.before.w + 50 && ui.after.h === ui.before.h + 50, `${ui.before.w}×${ui.before.h} → ${ui.after.w}×${ui.after.h}`);
check('والتوست بيقول إنه اتوسّع', ui.toast === 'canvasExpanded', ui.toast);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
