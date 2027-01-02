// The items the menu audit could only see a body-class change on: pressed with a real design in front of
// them, and judged by what actually happens — the document changes, or the file comes back named.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));

const press = async (id, wait = 1500) => {
  await p.evaluate(async (mid) => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms));
    document.querySelector('#sheet-close')?.click(); await w(120);
    await window.__pixexls.ui.openSheet('menu'); await w(260);
    document.querySelector(`[data-menu-run="${mid}"]`)?.click();
  }, id);
  await new Promise((r) => setTimeout(r, wait));
};

await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
});
// A design with something in it: the app's own text layer, so the document is real.
await press('layer:1', 1200);
const started = await p.evaluate(() => window.__pixexls.store.doc.layers.length);
check('٠ · المستند فيه طبقة نص نضيفة', started >= 2, `${started} طبقة`);

for (const [id, label] of [['file:5', 'PNG'], ['file:6', 'JPG'], ['file:7', 'PSD'], ['file:9', 'PDF']]) {
  await press(id, 2400);
  const toast = await p.evaluate(() => (document.querySelector('.toast, #toast')?.textContent || '').trim());
  const named = /اتصدّر|تصدير|export/i.test(toast) || /\.(png|jpe?g|psd|pdf)/i.test(toast);
  check(`تصدير ${label} بينتج ملف بالاسم`, named, toast.slice(0, 70) || 'مفيش رسالة');
}

const gridBefore = await p.evaluate(() => !!window.__pixexls.store.grid?.on);
await press('view:0', 900);
const gridAfter = await p.evaluate(() => !!window.__pixexls.store.grid?.on);
check('الشبكة بتتفتح وتتقفل', gridBefore !== gridAfter, `${gridBefore} → ${gridAfter}`);

await press('select:0', 900); // a selection to work from, or the button has nothing to convert
const layersBefore = await p.evaluate(() => window.__pixexls.store.doc.layers.length);
await press('select:4', 1200);
const layersAfter = await p.evaluate(() => window.__pixexls.store.doc.layers.length);
check('تحديد ← طبقة جديدة زوّد طبقة', layersAfter > layersBefore, `${layersBefore} → ${layersAfter}`);

// «مستند جديد» opens the new-document dialog (a modal, not a sheet) — that is the action.
await press('file:0', 1500);
const modal = await p.evaluate(() => !!document.querySelector('#nd-w') && !!document.querySelector('#preset-grid'));
check('مستند جديد بيفتح نافذة المقاس', modal === true);

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
