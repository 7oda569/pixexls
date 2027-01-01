// Smart objects: the report has to count them, the cleanup has to actually shrink the picture they carry,
// the look has to stay within the step's own bar, and undo has to put the full-size source back.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 2500));

const setup = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(500);
  const store = window.__pixexls.store;
  const base = new URL('.', location.href).href;
  const smart = await import(`${base}js/engines/smart-object-engine.js`);
  const c = document.createElement('canvas'); c.width = 1200; c.height = 1200;
  const x = c.getContext('2d');
  for (let i = 0; i < 1200; i += 24) { x.fillStyle = `hsl(${(i * 2) % 360},70%,50%)`; x.fillRect(0, i, 1200, 24); }
  const layer = store.addImageLayer(c.toDataURL('image/png'), 1200, 1200, 'سماوة كبيرة');
  smart.convertToSmart(store.doc, layer);
  // shown small: 300×300 on screen, while the smart source stays 1080×1080
  layer.w = 300; layer.h = 300;
  const op = (layer.ops || []).find((o) => o.type === 'image');
  if (op) { op.w = 300; op.h = 300; }
  delete layer.canvas;
  store.commit('setup', { coalesce: false }); await w(700);
  const reg = store.doc.smartObjects[layer.smartId];
  return { smartId: layer.smartId, sourceW: reg.w, sourceH: reg.h, layerW: layer.w };
});
check('1 · الطبقة الذكية موجودة ومصدرها ١٠٨٠ واللي بيظهر ٣٠٠', setup.sourceW === 1080 && setup.layerW === 300, JSON.stringify(setup));

const report = await p.evaluate(async () => {
  await window.__pixexls.ui.openSheet('psdClean');
  await new Promise((r) => setTimeout(r, 800));
  return { summary: document.querySelector('#pc-summary')?.textContent || '' };
});
check('2 · التقرير بيعدّ الـsmart object اللي مصدره أكبر من مقاسه', /1 smart object/.test(report.summary), report.summary.slice(0, 120));

const applied = await p.evaluate(async () => {
  const store = window.__pixexls.store;
  const before = { ...store.doc.smartObjects[Object.keys(store.doc.smartObjects)[0]] };
  document.querySelector('#pc-apply').click();
  const t0 = Date.now();
  let state = '';
  while (Date.now() - t0 < 40000) {
    await new Promise((r) => setTimeout(r, 400));
    state = document.querySelector('#pc-state')?.textContent || '';
    if (state.includes('اتشال') || state.includes('مفيش خطوة')) break;
  }
  const after = { ...store.doc.smartObjects[Object.keys(store.doc.smartObjects)[0]] };
  return { before: { w: before.w, h: before.h }, after: { w: after.w, h: after.h }, state, steps: document.querySelector('#pc-steps')?.innerText || '' };
});
check('3 · المصدر اتصغّر فعلًا', applied.after.w < applied.before.w && applied.after.h < applied.before.h, `${applied.before.w}×${applied.before.h} → ${applied.after.w}×${applied.after.h}`);
check('4 · والخطوة عدّت بحدها المكتوب (مستويين من ٢٥٥ و٥٪)', /تصغير الـsmart objects: اتعملت/.test(applied.steps), (applied.steps.split('\n')[2] || applied.steps.slice(-90)).slice(0, 130));
check('5 · وسطر الحالة بيقول اتصغّر كام', /اتصغّر 1 smart object/.test(applied.state), applied.state.slice(0, 90));

const undone = await p.evaluate(async () => {
  const store = window.__pixexls.store;
  document.querySelector('#pc-undo').click();
  await new Promise((r) => setTimeout(r, 700));
  const reg = store.doc.smartObjects[Object.keys(store.doc.smartObjects)[0]];
  return { w: reg.w, h: reg.h };
});
check('6 · التراجع رجّع المصدر الكبير', undone.w === applied.before.w && undone.h === applied.before.h, JSON.stringify(undone));
check('7 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/psd-smart-0149-49.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
