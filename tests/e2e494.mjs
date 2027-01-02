// Every export names its file, with the right extension. A file called "download" with no type is the kind
// of small thing that makes a person distrust the whole app — measured from the message the app shows.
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
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const s = window.__pixexls.store;
  s.doc.name = 'بوستر الاختبار';
  s.doc.layers.push({ id: 'ex-1', name: 'مستطيل', type: 'shape', shape: 'rect', x: 30, y: 30, w: 400, h: 300, fill: '#c81d25', visible: true, opacity: 1, blend: 'normal' });
  s.commit('export-name', { coalesce: false });
  await w(300);
});
const press = async (id) => {
  await p.evaluate(async (mid) => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms));
    document.querySelector('#sheet-close')?.click(); await w(120);
    await window.__pixexls.ui.openSheet('menu'); await w(260);
    document.querySelector(`[data-menu-run="${mid}"]`)?.click();
  }, id);
  await new Promise((r) => setTimeout(r, 2200));
  return p.evaluate(() => (document.querySelector('.toast, #toast')?.textContent || '').trim());
};
for (const [id, label, ext] of [['file:5', 'PNG', '.png'], ['file:6', 'JPG', '.jpg'], ['file:7', 'PSD', '.psd'], ['file:8', 'SVG', '.svg'], ['file:9', 'PDF', '.pdf']]) {
  const toast = await press(id);
  const named = new RegExp(`\\${ext}$`, 'i').test(toast);
  check(`تصدير ${label} بينتج اسم بامتداد ${ext}`, named, toast.slice(-60) || 'مفيش رسالة');
}
// The warning for a design that will not show must be short enough to read on a phone.
const low = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  s.doc.layers.push({ id: 'low-1', name: 'نص أبيض', type: 'text', text: 'أبيض على أبيض', x: 40, y: 40, w: 500, h: 90, size: 44, color: '#ffffff', visible: true, opacity: 1, blend: 'normal' });
  s.commit('low', { coalesce: false });
  await w(300);
  return true;
});
await press('file:5');
const lowToast = await p.evaluate(() => (document.querySelector('.toast, #toast')?.textContent || '').trim());
check('رسالة التصدير قصيرة ومقروءة على الموبايل', lowToast.length > 0 && lowToast.length <= 70, `${lowToast.length} حرف — ${lowToast}`);
// The written limit: the file carries its pictures, there is no outside link.
const note = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#sheet-close')?.click(); await w(200);
  await window.__pixexls.ui.openSheet('export'); await w(700);
  return (document.querySelector('#ex-self-contained')?.textContent || '').trim();
});
check('لوحة التصدير بتقول إن الملف بيضمّن الأصول', /بيضمّن|carries every picture/i.test(note), note.slice(0, 70));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
