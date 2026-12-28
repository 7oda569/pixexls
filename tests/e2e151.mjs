// Multi-page PDF E2E: three pages with different artwork come out as one PDF with three pages, and
// each rendered page really shows its own page's colour — checked with pdfinfo and pdftoppm.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile151-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(500);

const built = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const ee = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  s.doc.layers = [];
  s.doc.background = 'color';
  s.doc.backgroundColor = '#ffffff';
  s.addLayer('shape', { shape: 'rect', x: 100, y: 100, w: 880, h: 880, fill: '#d92b2b', radius: 0 });
  s.addPage({ name: 'صفحة ٢' });
  s.addLayer('shape', { shape: 'rect', x: 100, y: 100, w: 880, h: 880, fill: '#2b6fd9', radius: 0 });
  s.addPage({ name: 'صفحة ٣' });
  s.addLayer('shape', { shape: 'rect', x: 100, y: 100, w: 880, h: 880, fill: '#2b9d4b', radius: 0 });
  const pages = s.pageCount();
  const one = await ee.exportPdf(s.doc, 0.9, { allPages: false });
  const all = await ee.exportPdf(s.doc, 0.9, { allPages: true });
  const toB64 = async (blob) => { const bytes = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return { b64: btoa(bin), size: bytes.length }; };
  return { pages, one: await toB64(one.blob), all: await toB64(all.blob), activePage: s.doc.activePage };
});
check('المستند فيه ٣ صفحات', built.pages === 3, `${built.pages} صفحة · المفتوحة ${built.activePage + 1}`);
const write = (b64, name) => { const p = `/tmp/${name}`; fs.writeFileSync(p, Buffer.from(b64, 'base64')); return p; };
const onePath = write(built.one.b64, 'pages-one.pdf');
const allPath = write(built.all.b64, 'pages-all.pdf');
const oneInfo = execFileSync('pdfinfo', [onePath], { encoding: 'utf8' });
const allInfo = execFileSync('pdfinfo', [allPath], { encoding: 'utf8' });
const count = (info) => Number(/Pages:\s+(\d+)/.exec(info)?.[1] || 0);
check('من غير الخيار الـPDF صفحة واحدة', count(oneInfo) === 1, `${count(oneInfo)} صفحة · ${built.one.size} بايت`);
check('ومع «كل الصفحات» الـPDF فيه ٣ صفحات', count(allInfo) === 3, `${count(allInfo)} صفحة · ${built.all.size} بايت`);

// Each page must carry its own artwork: render them and read the middle pixel.
execFileSync('pdftoppm', ['-png', '-r', '36', allPath, '/tmp/px151']);
const files = fs.readdirSync('/tmp').filter((f) => f.startsWith('px151-') && f.endsWith('.png')).sort();
check('الملف طلع ٣ صور مرسومة', files.length === 3, files.join(','));
const colours = await page.evaluate(async (paths) => {
  const out = [];
  for (const p of paths) {
    const b64 = p.b64;
    const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = `data:image/png;base64,${b64}`; });
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(Math.floor(cv.width / 2), Math.floor(cv.height / 2), 1, 1).data;
    out.push([d[0], d[1], d[2]]);
  }
  return out;
}, files.map((f) => ({ b64: fs.readFileSync(`/tmp/${f}`).toString('base64') })));
const near = (c, want) => Math.abs(c[0] - want[0]) < 40 && Math.abs(c[1] - want[1]) < 40 && Math.abs(c[2] - want[2]) < 40;
check('الصفحة الأولى حمرا', near(colours[0], [217, 43, 43]), colours[0].join(','));
check('والتانية زرقا', near(colours[1], [43, 111, 217]), colours[1].join(','));
check('والتالتة خضرا', near(colours[2], [43, 157, 75]), colours[2].join(','));

const ui = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 800));
  const box = document.querySelector('#ex-all-pages');
  if (!box) return { has: false };
  box.checked = true;
  box.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 200));
  return { has: true, label: box.parentElement.textContent.trim(), opts: window.__pixexls.ui.exportOpts };
});
check('الخيار بيظهر في لوحة التصدير مع ٣ صفحات', ui.has === true && /3 صفحة/.test(ui.label), ui.label.slice(0, 40));
check('وبيحفظ allPages في خيارات التصدير', ui.opts?.allPages === true, JSON.stringify(ui.opts));

const single = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.deletePage(2); s.deletePage(1);
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  return { pages: s.pageCount(), has: !!document.querySelector('#ex-all-pages') };
});
check('وبصفحة واحدة الخيار مابيظهرش', single.pages === 1 && single.has === false, `${single.pages} صفحة`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
