// Watermark E2E: the mark is burned into the exported files (PNG/PDF) and the design itself
// stays clean; an empty field means no mark at all.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile166-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const marks = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { exportImage } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const wm = await import(new URL('js/engines/watermark-engine.js', document.baseURI).href);
  const inkOf = (canvas) => {
    const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) n += 1;
    return n;
  };
  const plain = await exportImage(s.doc, 'png', 0.9, {});
  const marked = await exportImage(s.doc, 'png', 0.9, { watermark: { text: 'مسودة', opacity: 0.3 } });
  const empty = await exportImage(s.doc, 'png', 0.9, { watermark: { text: '   ' } });
  const strong = await exportImage(s.doc, 'png', 0.9, { watermark: { text: 'مسودة', opacity: 0.55 } });
  const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
  const a = await bytesOf(plain.blob); const b = await bytesOf(empty.blob);
  const docInk = inkOf(s.doc.layers.length ? plain.canvas : plain.canvas);
  return {
    plainInk: inkOf(plain.canvas), markedInk: inkOf(marked.canvas), strongInk: inkOf(strong.canvas),
    emptyInk: inkOf(empty.canvas),
    sameAsPlain: a.length === b.length && a.every((v, i) => v === b[i]),
    enabled: wm.watermarkEnabled({ text: 'x' }), disabled: wm.watermarkEnabled({ text: '  ' }),
    size: marked.blob.size, plainSize: plain.blob.size
  };
});
check('بدون علامة مائية الصفحة فاضية', marks.plainInk === 0, `${marks.plainInk} بكسل`);
check('مع «مسودة» ظهر حبر على الصفحة', marks.markedInk > 500, `${marks.markedInk} بكسل`);
check('شفافية أعلى = حبر أكتر', marks.strongInk > marks.markedInk, `${marks.markedInk} → ${marks.strongInk}`);
check('خانة فاضية = مفيش علامة (نفس الملف)', marks.sameAsPlain && marks.emptyInk === 0, `${marks.emptyInk} بكسل`);
check('حالة التشغيل بتتقرأ صح', marks.enabled === true && marks.disabled === false, '');

const pdfMark = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { buildPdf } = await import(new URL('js/engines/pdf-writer.js', document.baseURI).href);
  const plain = await buildPdf(s.doc, 0.85, {});
  const marked = await buildPdf(s.doc, 0.85, { watermark: { text: 'مسودة', opacity: 0.3 } });
  const bytes = async (b) => new Uint8Array(await b.arrayBuffer());
  const a = await bytes(plain); const b = await bytes(marked);
  const head = new TextDecoder().decode(b.slice(0, 8));
  return { plainSize: a.length, markedSize: b.length, different: a.length !== b.length, head };
});
check('الـPDF بالعلامة المائية ملف سليم', pdfMark.head.startsWith('%PDF-'), pdfMark.head);
check('والملف اتغيّر فعلاً', pdfMark.different, `${pdfMark.plainSize} → ${pdfMark.markedSize} بايت`);

const ui = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  const text = document.querySelector('#ex-wm-text');
  const op = document.querySelector('#ex-wm-opacity');
  if (!text || !op) return { has: false };
  text.value = 'عيّنة للعميل';
  text.dispatchEvent(new Event('input'));
  op.value = '42';
  op.dispatchEvent(new Event('input'));
  await new Promise((r) => setTimeout(r, 200));
  const opts = window.__pixexls.ui.exportOpts || {};
  return { has: true, text: opts.watermark?.text, opacity: opts.watermark?.opacity, label: document.querySelector('#ex-wm-opacity-label')?.textContent || '' };
});
check('في خانة علامة مائية في شيت التصدير', ui.has === true, '');
check('والكتابة بتوصل لخيارات التصدير', ui.text === 'عيّنة للعميل' && Math.abs(ui.opacity - 0.42) < 0.001, `${ui.text} · ${ui.opacity}`);
check('والرقم بيتحدّث جنب الشريط', ui.label === '42%', ui.label);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
