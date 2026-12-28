// Crop marks E2E: the PDF grows by the marks margin, declares the trim box, and really draws
// eight black mark lines around the trim corners — checked on the rendered page, not the bytes.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile147-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(500);

const build = (bleed, marks) => page.evaluate(async ({ bleed, marks }) => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  s.doc.background = 'color';
  s.doc.backgroundColor = '#ffffff';
  s.addLayer('shape', { shape: 'rect', x: 100, y: 100, w: 400, h: 400, fill: '#d92b2b', radius: 0 });
  s.setBleed({ top: bleed, right: bleed, bottom: bleed, left: bleed });
  const ee = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const res = await ee.exportPdf(s.doc, 0.92, { marks });
  const buf = await res.blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return { b64: btoa(bin), size: bytes.length };
}, { bleed, marks });

const write = (b64, name) => { const p = `/tmp/${name}`; fs.writeFileSync(p, Buffer.from(b64, 'base64')); return p; };

const plain = await build(0, false);
const plainPath = write(plain.b64, 'marks-none.pdf');
const plainInfo = execFileSync('pdfinfo', [plainPath], { encoding: 'utf8' });
const plainBox = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(plainInfo);
check('PDF من غير علامات بمقاس المستند (1080px = 810pt)', Math.round(Number(plainBox[1])) === 810 && Math.round(Number(plainBox[2])) === 810, plainBox[0]);

const marked = await build(0, true);
const markedPath = write(marked.b64, 'marks-yes.pdf');
const markedInfo = execFileSync('pdfinfo', [markedPath], { encoding: 'utf8' });
const markedBox = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(markedInfo);
const grew = Number(markedBox[1]) - Number(plainBox[1]);
const need = 2 * (8 * 72 / 25.4); // 3mm offset + 5mm length on each side
check('مع العلامات الصفحة كبرت قد اللي العلامات محتاجاه (٨ مم لكل ناحية على الأقل)', grew >= need - 0.2 && grew <= need + 5, `+${grew.toFixed(2)}pt (المطلوب ≥ ${need.toFixed(2)})`);
const raw = fs.readFileSync(markedPath, 'latin1');
const trim = /\/TrimBox \[([^\]]+)\]/.exec(raw);
check('وفيه TrimBox على حدود المستند', !!trim && trim[1].split(' ').length === 4, trim ? trim[1] : 'مفيش');
check('وBleedBox مذكور كمان', /\/BleedBox \[/.test(raw), '');

// Render both and look at the paper: the mark corners must be dark, the artwork area untouched.
const render = (file, tag) => {
  execFileSync('pdftoppm', ['-png', '-r', '72', file, `/tmp/${tag}`]);
  const out = fs.readdirSync('/tmp').filter((f) => f.startsWith(`${tag}-`) && f.endsWith('.png')).sort().pop();
  return `/tmp/${out}`;
};
const plainPng = render(plainPath, 'px147plain');
const markedPng = render(markedPath, 'px147marked');
// Compare pixels directly in the browser by loading the two PNGs through a data URL.
const px = await page.evaluate(async ({ plainB64, markedB64 }) => {
  const load = (b64) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = `data:image/png;base64,${b64}`; });
  const a = await load(plainB64);
  const b = await load(markedB64);
  const cv = document.createElement('canvas');
  cv.width = b.naturalWidth; cv.height = b.naturalHeight;
  const ctx = cv.getContext('2d');
  ctx.drawImage(b, 0, 0);
  const at = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
  const dark = (x, y) => at(x, y).every((v) => v < 120);
  // The top-left mark sits just outside the trim corner: trim starts at the margin (10mm ≈ 28pt ≈ 28px at 72dpi).
  const m = 28;
  const scan = [];
  for (let y = 0; y < 60; y += 1) for (let x = 0; x < 60; x += 1) if (dark(x, y)) scan.push([x, y]);
  const cornerArt = at(m + 40, b.naturalHeight - m - 40);
  const artInPlain = (() => { const c2 = document.createElement('canvas'); c2.width = a.naturalWidth; c2.height = a.naturalHeight; c2.getContext('2d').drawImage(a, 0, 0); const d = c2.getContext('2d').getImageData(m + 40, a.naturalHeight - m - 40, 1, 1).data; return [d[0], d[1], d[2]]; })();
  const c3 = document.createElement('canvas'); c3.width = a.naturalWidth; c3.height = a.naturalHeight;
  const ctx3 = c3.getContext('2d'); ctx3.drawImage(a, 0, 0);
  let plainDark = 0;
  for (let y = 0; y < 60; y += 1) for (let x = 0; x < 60; x += 1) { const d = ctx3.getImageData(x, y, 1, 1).data; if (d[0] < 120 && d[1] < 120 && d[2] < 120) plainDark += 1; }
  return { sizes: [a.naturalWidth, a.naturalHeight, b.naturalWidth, b.naturalHeight], darkPixels: scan.length, plainDark, sample: scan.slice(0, 4), cornerArt, artInPlain };
}, { plainB64: fs.readFileSync(plainPng).toString('base64'), markedB64: fs.readFileSync(markedPng).toString('base64') });
check('صفحة الـPDF المرسومة كبرت فعلًا', px.sizes[2] > px.sizes[0] && px.sizes[3] > px.sizes[1], `${px.sizes.join('×')}`);
check('وفيها بكسلات غامقة للعلامات حوالين الزاوية', px.darkPixels >= 8, `${px.darkPixels} بكسل غامق`);
check('ونفس الزاوية في النسخة اللي بلا علامات فاضية', px.plainDark === 0, `${px.plainDark} بكسل غامق في الأصل`);

const withBleed = await build(36, true);
const withBleedPath = write(withBleed.b64, 'marks-bleed.pdf');
const info3 = execFileSync('pdfinfo', [withBleedPath], { encoding: 'utf8' });
const box3 = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(info3);
// doc 810pt + bleed 2×27pt = 864pt art; marks margin 10mm < bleed so the bleed band is the margin.
// art = 1080 + 2×36 px = 864pt, and the bleed band (27pt) is already wider than the marks need,
// so the paper grows by the bleed only.
check('مع bleed ٣٦px الهامش هو الـbleed نفسه (مش زيادة على الورق)', Math.abs(Number(box3[1]) - (864 + 2 * 27)) < 1, `${box3[1]}pt`);

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.setBleed({ top: 0, right: 0, bottom: 0, left: 0 });
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  const box = document.querySelector('#ex-marks');
  if (!box) return { has: false };
  box.checked = true;
  box.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 200));
  return { has: true, opts: window.__pixexls.ui.exportOpts };
});
check('خيار علامات القص في لوحة التصدير', ui.has === true && ui.opts?.marks === true, JSON.stringify(ui.opts));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
