// In-editor OCR: open an image layer, press «استخرج النص», get the Arabic text in the panel,
// then «حطها طبقة نص» turns it into a real text layer — measured, not assumed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const REFERENCE = ['الطبقات', 'طبقة رسم', 'طبقة نص', 'طبقة شكل', 'طبقة صورة', 'دمج لأسفل', 'تسطيح الكل',
  'مجموعة جديدة', 'لصق طبقة منسوخة', 'تحديد متعدد', 'اقفل الكل', 'شيل القفل', 'اخفي الكل', 'اظهر الكل',
  'دور على طبقة بالاسم', 'مخفية', 'مقفولة', 'نصوص', 'أشكال', 'ظاهر'];
const norm = (s) => String(s || '')
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[^\u0621-\u064A0-9\s]/g, ' ')
  .replace(/\s+/g, ' ').trim();

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile188-')), protocolTimeout: 240000 });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(1200);

const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const blob = await (await fetch('./tests/fixtures/mobile-layers-121.png')).blob();
  const dataUrl = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(blob); });
  const probe = new Image();
  await new Promise((res, rej) => { probe.onload = res; probe.onerror = rej; probe.src = dataUrl; });
  const layer = store.addImageLayer(dataUrl, probe.naturalWidth, probe.naturalHeight, 'صورة فيها نص');
  return { id: layer.id, w: probe.naturalWidth, h: probe.naturalHeight, active: store.active?.name || null };
});
check('طبقة صورة فيها نص جاهزة', setup.w > 200 && setup.active === 'صورة فيها نص', `${setup.w}×${setup.h}`);

// the button lives in the layers panel and opens the OCR panel
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await wait(600);
check('زرار «استخرج النص» موجود في لوحة الطبقات', await page.$('#layers-ocr') !== null, '');
await page.click('#layers-ocr');
await wait(700);
check('لوحة OCR بتفتح جوه المحرر', await page.$('#ocr-run') !== null && await page.$('#ocr-text') !== null, '');

await page.click('#ocr-run');
const t0 = Date.now();
await page.waitForFunction(() => {
  const s = document.querySelector('#ocr-status');
  return s && /\d+ms/.test(s.textContent || '');
}, { timeout: 200000, polling: 250 });
const wall = Date.now() - t0;

const out = await page.evaluate(() => ({
  text: document.querySelector('#ocr-text').value,
  status: document.querySelector('#ocr-status').textContent,
  layerEnabled: !document.querySelector('#ocr-layer').disabled,
  copyEnabled: !document.querySelector('#ocr-copy').disabled
}));
const flat = norm(out.text);
const found = REFERENCE.filter((w) => flat.includes(norm(w)));
const engineMs = Number((out.status.match(/(\d+)ms/) || [])[1] || 0);
const conf = Number((out.status.match(/ثقة\s*(\d+)/) || [])[1] || 0);
console.log(`\nالقياس جوه المحرر: ${found.length}/20 كلمة · ثقة ${conf}% · ${engineMs}ms · إجمالي ${wall}ms`);
console.log('النص: ' + out.text.replace(/\n+/g, ' | ').slice(0, 300) + '\n');

check('النص اتقرأ جوه المحرر', out.text.trim().length > 40, `${out.text.trim().length} حرف`);
check('الكلمات الصح ≥ ١٢ من ٢٠', found.length >= 12, `${found.length}/20`);
check('الثقة والزمن مسجّلين', conf >= 45 && engineMs > 0, `${conf}% · ${engineMs}ms`);
check('زرار «حطها طبقة نص» اتفتح', out.layerEnabled && out.copyEnabled, '');

await page.screenshot({ path: '/downloads/ocr-in-editor-132.png' });

const added = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  document.querySelector('#ocr-layer').click();
  await new Promise((r) => setTimeout(r, 700));
  const textLayers = store.doc.layers.filter((l) => l.type === 'text');
  const top = textLayers[textLayers.length - 1];
  return { count: textLayers.length, chars: top ? String(top.text || '').length : 0 };
});
check('«حطها طبقة نص» بتضيف طبقة نص بجد', added.count >= 1 && added.chars > 40, `${added.count} طبقة · ${added.chars} حرف`);

const undone = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  store.undo();
  await new Promise((r) => setTimeout(r, 400));
  return { before, after: store.doc.layers.length };
});
check('تراجع واحد بيشيل طبقة النص', undone.after === undone.before - 1, `${undone.before} → ${undone.after}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
