// File compatibility (req. 142/271): a project saved by an older build must open, keep its artwork, and
// the About panel must show how many files are older and upgrade them on request.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(700);

// Seed a project exactly as an old build would have written it: no version, text with fill/fontSize,
// a raster layer with no op log.
const seeded = await page.evaluate(async () => {
  const { idb } = await import(new URL('js/core/idb.js', document.baseURI).href);
  const old = {
    id: 'legacy-doc-1',
    name: 'مشروع قديم',
    width: 800,
    height: 600,
    background: 'white',
    layers: [
      { id: 'l1', type: 'text', x: 40, y: 40, w: 300, h: 70, text: 'عنوان قديم', fill: '#ff3355', fontSize: 48 },
      { id: 'l2', type: 'raster', x: 0, y: 0, w: 800, h: 600 }
    ]
  };
  await idb.put({ id: old.id, name: old.name, width: old.width, height: old.height, updatedAt: new Date().toISOString(), thumb: '', data: old });
  return { id: old.id };
});
check('ملف قديم اتزرع في التخزين', !!seeded.id, seeded.id);

const opened = await page.evaluate(async (id) => {
  const { store } = window.__pixexls;
  const ok = await store.openProject(id);
  return { ok, layers: store.doc.layers.length, text: store.doc.layers[0]?.text, color: store.doc.layers[0]?.color, size: store.doc.layers[0]?.size, version: store.doc.version, migration: store.doc.migration };
}, seeded.id);
check('الملف القديم فتح ورسمه موجود', opened.ok && opened.layers === 2 && opened.text === 'عنوان قديم', JSON.stringify(opened));
check('النص خد لونه وحجمه الصح بعد الترقية', opened.color === '#ff3355' && opened.size === 48, JSON.stringify({ c: opened.color, s: opened.size }));
check('الملف بقى على الإصدار الحالي', opened.version >= 2 && !!opened.migration, JSON.stringify(opened.migration));

const about = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('about');
  for (let i = 0; i < 40 && !/الإصدار|version/.test(document.querySelector('#compat-line')?.textContent || ''); i += 1) await new Promise((r) => setTimeout(r, 100));
  return {
    line: document.querySelector('#compat-line')?.textContent?.trim() || '',
    btnVisible: !document.querySelector('#compat-migrate')?.hidden,
    note: document.querySelector('#compat-note')?.textContent?.trim() || ''
  };
});
check('لوحة «حول» بتعرض حالة الملفات', /مشروع محفوظ/.test(about.line), about.line.slice(0, 80));
check('وفيها زرار ترقية لما فيه ملفات قديمة', about.btnVisible, about.note.slice(0, 60));

const migrated = await page.evaluate(async () => {
  document.querySelector('#compat-migrate')?.click();
  for (let i = 0; i < 60 && /بنرقّي|Upgrading/.test(document.querySelector('#compat-note')?.textContent || ''); i += 1) await new Promise((r) => setTimeout(r, 100));
  const note = document.querySelector('#compat-note')?.textContent?.trim() || '';
  const { idb } = await import(new URL('js/core/idb.js', document.baseURI).href);
  const rec = await idb.get('legacy-doc-1');
  return { note, storedVersion: Number(rec?.data?.version) || 0, btnHidden: !!document.querySelector('#compat-migrate')?.hidden };
});
check('الترقية اشتغلت وبقت مكتوبة في التخزين', migrated.storedVersion >= 2, JSON.stringify(migrated));
check('بعد الترقية الزرار بيختفي', migrated.btnHidden, migrated.note.slice(0, 70));

const reopen = await page.evaluate(async (id) => {
  const { store } = window.__pixexls;
  const ok = await store.openProject(id);
  return { ok, text: store.doc.layers[0]?.text, color: store.doc.layers[0]?.color };
}, seeded.id);
check('المشروع لسه بيفتح عادي بعد الترقية', reopen.ok && reopen.text === 'عنوان قديم' && reopen.color === '#ff3355', JSON.stringify(reopen));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(() => window.__pixexls.shell.ui.openSheet('about'));
await wait(600);
await page.screenshot({ path: '/tmp/e2e254-compat.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
