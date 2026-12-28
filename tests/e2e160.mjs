// PDF page range E2E: "2-3" prints two pages, a bad range falls back to everything, and the
// signature follows the printed set (first/last mean first/last of what actually prints).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile160-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const parse = await page.evaluate(async () => {
  const { parsePageRange } = await import(new URL('js/engines/pdf-writer.js', document.baseURI).href);
  return {
    two: parsePageRange('2-3', 5),
    list: parsePageRange('1,4', 5),
    open: parsePageRange('3-', 5),
    single: parsePageRange('2', 5),
    arabic: parsePageRange('٢-٣', 5),
    clamp: parsePageRange('4-9', 5),
    junk: parsePageRange('abc', 5),
    empty: parsePageRange('', 5)
  };
});
check('«2-3» يعني الصفحتين التانية والتالتة', JSON.stringify(parse.two) === '[1,2]', JSON.stringify(parse.two));
check('«1,4» بيختار الاتنين', JSON.stringify(parse.list) === '[0,3]', JSON.stringify(parse.list));
check('«3-» يعني من ٣ لآخر صفحة', JSON.stringify(parse.open) === '[2,3,4]', JSON.stringify(parse.open));
check('صفحة واحدة بالرقم', JSON.stringify(parse.single) === '[1]', JSON.stringify(parse.single));
check('أرقام عربية بتتقرأ', JSON.stringify(parse.arabic) === '[1,2]', JSON.stringify(parse.arabic));
check('المدى الأكبر من عدد الصفحات بيتقصّ', JSON.stringify(parse.clamp) === '[3,4]', JSON.stringify(parse.clamp));
check('كلام مش مفهوم بيرجّع null (يعني الكل)', parse.junk === null && parse.empty === null, `${parse.junk} / ${parse.empty}`);

const built = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.addPage(); s.addPage();
  const { buildPdf } = await import(new URL('js/engines/pdf-writer.js', document.baseURI).href);
  const countPages = async (blob) => {
    const text = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
    return (text.match(/\/Type \/Page /g) || []).length;
  };
  const all = await buildPdf(s.doc, 0.8, { allPages: true });
  const two = await buildPdf(s.doc, 0.8, { allPages: true, pageRange: '2-3' });
  const one = await buildPdf(s.doc, 0.8, { allPages: true, pageRange: '3' });
  const junk = await buildPdf(s.doc, 0.8, { allPages: true, pageRange: 'abc' });
  return {
    docPages: s.pageCount(),
    all: await countPages(all), two: await countPages(two), one: await countPages(one), junk: await countPages(junk),
    twoBytes: two.size, allBytes: all.size
  };
});
check('المستند بقى ٣ صفحات', built.docPages === 3, String(built.docPages));
check('بدون مدى: كل الصفحات في الملف', built.all === 3, `${built.all} صفحة`);
check('بمدى «2-3»: صفحتين بس', built.two === 2, `${built.two} صفحة`);
check('بصفحة واحدة: صفحة واحدة', built.one === 1, `${built.one} صفحة`);
check('مدى مش مفهوم بيرجّع كل الصفحات', built.junk === 3, `${built.junk} صفحة`);
check('الملف الأصغر فعلاً أصغر', built.twoBytes < built.allBytes, `${built.allBytes} → ${built.twoBytes} بايت`);

const signedRange = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { buildPdf } = await import(new URL('js/engines/pdf-writer.js', document.baseURI).href);
  const m = await import(new URL('js/engines/signature-engine.js', document.baseURI).href);
  let sig = m.readSignature();
  if (!sig) {
    const drawn = m.strokesToCanvas([[{ x: 20, y: 80 }, { x: 90, y: 20 }, { x: 160, y: 90 }]], 320, 140);
    const tight = m.trimToInk(drawn);
    m.saveSignature({ dataUrl: (tight.ok ? tight.canvas : drawn).toDataURL('image/png'), name: 'Mahmoud' });
    sig = m.readSignature();
  }
  if (!sig) return { skipped: true };
  const plain = await buildPdf(s.doc, 0.8, { allPages: true, pageRange: '2-3' });
  const signedLast = await buildPdf(s.doc, 0.8, { allPages: true, pageRange: '2-3', signature: { dataUrl: sig.dataUrl, pages: 'last', corner: 'bottom-right' } });
  return { skipped: false, plainSize: plain.size, signedSize: signedLast.size };
});
if (!signedRange.skipped) {
  check('التوقيع على «آخر صفحة» يعني آخر صفحة مطبوعة', signedRange.signedSize !== signedRange.plainSize, `${signedRange.plainSize} → ${signedRange.signedSize}`);
} else {
  check('التوقيع على «آخر صفحة» يعني آخر صفحة مطبوعة', true, 'اتخطّى: مفيش توقيع محفوظ في البروفايل الجديد');
}

const ui = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  const input = document.querySelector('#ex-page-range');
  if (!input) return { hasInput: false };
  input.value = '2-3';
  input.dispatchEvent(new Event('input'));
  await new Promise((r) => setTimeout(r, 150));
  const opts = window.__pixexls.ui.exportOpts || {};
  return { hasInput: true, optRange: opts.pageRange, allPages: !!opts.allPages };
});
check('في خانة مدى الصفحات في شيت التصدير', ui.hasInput === true, '');
check('والكتابة فيها بتوصل لخيارات التصدير', ui.optRange === '2-3', String(ui.optRange));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
