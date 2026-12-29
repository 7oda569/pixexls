// OCR E2E: the standalone page extracts Arabic text from a real screenshot, on device,
// with no key and no server. The check is a measured one: how many reference words came back,
// and how long it took — not "it ran".
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// what the screenshot actually says (the layers panel of 0.121.0)
const REFERENCE = ['الطبقات', 'طبقة رسم', 'طبقة نص', 'طبقة شكل', 'طبقة صورة', 'دمج لأسفل', 'تسطيح الكل',
  'مجموعة جديدة', 'لصق طبقة منسوخة', 'تحديد متعدد', 'اقفل الكل', 'شيل القفل', 'اخفي الكل', 'اظهر الكل',
  'دور على طبقة بالاسم', 'مخفية', 'مقفولة', 'نصوص', 'أشكال', 'ظاهر'];
const norm = (s) => String(s || '')
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[^\u0621-\u064A0-9\s]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile187-')), protocolTimeout: 240000 });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)));
await page.setViewport({ width: 900, height: 1100, deviceScaleFactor: 1 });
await page.goto(`${BASE}/ocr.html`, { waitUntil: 'networkidle2' });
await wait(600);

check('صفحة OCR المستقلة بتفتح', await page.$('#run') !== null, '');
const input = await page.$('#file');
await input.uploadFile('/workspace/pixexls/tests/fixtures/mobile-layers-121.png');
await wait(500);
check('الصورة اتقبلت وجاهزة للاستخراج', await page.evaluate(() => !document.getElementById('run').disabled && document.getElementById('preview').style.display === 'block'), '');

await page.click('#run');
const t0 = Date.now();
await page.waitForFunction(() => {
  const s = document.getElementById('status');
  return s && /خلص في|فشل/.test(s.textContent || '');
}, { timeout: 200000, polling: 300 });
const wall = Date.now() - t0;

const out = await page.evaluate(() => ({
  text: document.getElementById('text').value,
  status: document.getElementById('status').textContent,
  warn: document.getElementById('warn').textContent,
  copyEnabled: !document.getElementById('copy').disabled,
  openEnabled: !document.getElementById('open-editor').disabled
}));

const flat = norm(out.text);
const found = REFERENCE.filter((w) => flat.includes(norm(w)));
const conf = Number((out.status.match(/ثقة\s*(\d+)/) || [])[1] || 0);
const engineMs = Number((out.status.match(/خلص في\s*(\d+)ms/) || [])[1] || 0);

console.log(`\nالقياس: ${found.length}/${REFERENCE.length} كلمة صح · ثقة ${conf}% · محرّك ${engineMs}ms · إجمالي ${wall}ms`);
console.log('الكلمات اللي اتقرأت غلط: ' + REFERENCE.filter((w) => !found.includes(w)).join(' · '));
console.log('النص المستخرج: ' + out.text.replace(/\n+/g, ' | ').slice(0, 400) + '\n');

check('النص المستخرج مش فاضي', out.text.trim().length > 40, `${out.text.trim().length} حرف`);
check('الكلمات الصح ≥ ١٢ من ٢٠', found.length >= 12, `${found.length}/20`);
check('الثقة مسجّلة و ≥ ٤٥', conf >= 45, String(conf));
check('الزمن مسجّل بالمللي', engineMs > 0, `${engineMs}ms · إجمالي ${wall}ms`);
check('زرار النسخ اتفتح', out.copyEnabled, '');
check('زرار «افتحها في المحرر» اتفتح', out.openEnabled, '');
check('سطر الصدق ظاهر في الصفحة', await page.evaluate(() => /سطر صدق/.test(document.body.textContent || '')), '');
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await page.screenshot({ path: '/downloads/ocr-page-131.png', fullPage: false });

// the handoff into the editor: «افتحها في المحرر كطبقة نص» must land a real text layer
await page.click('#open-editor');
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);
const handoff = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const layer = (s.doc.layers || []).find((l) => l.type === 'text');
  return { url: location.search, has: !!layer, chars: layer ? String(layer.text || '').length : 0, name: layer ? layer.name : null };
});
check('«افتحها في المحرر» بتحط طبقة نص بجد', handoff.has && handoff.chars > 40, handoff.has ? `${handoff.chars} حرف` : 'مفيش طبقة');
check('التسليم بيتقرأ مرة واحدة وبعدها بيتشال', await page.evaluate(() => localStorage.getItem('pixexls-ocr-handoff') === null), '');
await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
