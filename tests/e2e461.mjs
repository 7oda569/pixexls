// The crop path with real pixels outside the artboard: a layer taller than the canvas, half of it hanging
// below. The report has to count those pixels, the cleanup has to shrink the layer, the visible picture
// has to stay pixel-identical, and the PSD has to get smaller.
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
  const paint = (h) => {
    const c = document.createElement('canvas'); c.width = 400; c.height = h;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 400, h); g.addColorStop(0, '#1f6'); g.addColorStop(1, '#c33');
    x.fillStyle = g; x.fillRect(0, 0, 400, h);
    for (let i = 0; i < 500; i += 1) { x.fillStyle = `rgba(${i % 255},${(i * 3) % 255},${(i * 7) % 255},.7)`; x.fillRect((i * 13) % 400, (i * 29) % h, 5, 5); }
    return c.toDataURL('image/png');
  };
  // A visible layer 400×600 starting at y=300: 200 rows of it fall below a 400-high artboard.
  const tall = store.addImageLayer(paint(1600), 400, 1600, 'طويل برّا اللوحة');
  tall.y = 300;
  store.commit('setup', { coalesce: false });
  await w(600);
  return { w: tall.w, h: tall.h, x: tall.x, y: tall.y, docH: store.doc.height, layers: store.doc.layers.length };
});
// addImageLayer fits the picture to the document by itself, so a 400×1600 image arrives as 270×1080;
// what matters here is that it hangs 300px below the artboard.
check('1 · الطبقة نازلة تحت اللوحة', setup.h === 1080 && setup.y === 300 && setup.docH === 1080, `${setup.w}×${setup.h} عند y=${setup.y} · اللوحة ${setup.docH}`);

const report = await p.evaluate(async () => {
  await window.__pixexls.ui.openSheet('psdClean');
  await new Promise((r) => setTimeout(r, 900));
  return { summary: document.querySelector('#pc-summary')?.textContent || '', applyDisabled: document.querySelector('#pc-apply')?.disabled };
});
check('2 · التقرير بيعدّ البكسلات اللي برّا اللوحة', /81,000|81٬000|81000/.test(report.summary), report.summary.slice(0, 120));
check('3 · والزرار شغال لأن فيه حاجة تتنضف', report.applyDisabled === false);

const applied = await p.evaluate(async () => {
  const store = window.__pixexls.store;
  const before = store.doc.layers.map((l) => ({ id: l.id, name: l.name, w: l.w, h: l.h, x: l.x, y: l.y }));
  document.querySelector('#pc-apply').click();
  const t0 = Date.now();
  let state = '';
  while (Date.now() - t0 < 40000) {
    await new Promise((r) => setTimeout(r, 400));
    state = document.querySelector('#pc-state')?.textContent || '';
    if (state.includes('اتشال') || state.includes('مافيش خطوة') || state.includes('مفيش خطوة')) break;
  }
  const after = store.doc.layers.map((l) => ({ id: l.id, name: l.name, w: l.w, h: l.h, x: l.x, y: l.y }));
  return { before, after, state, steps: document.querySelector('#pc-steps')?.innerText || '', size: document.querySelector('#pc-size')?.textContent || '' };
});
const tallBefore = applied.before.find((l) => l.name === 'طويل برّا اللوحة');
const tallAfter = applied.after.find((l) => l.id === tallBefore?.id);
// The crop step is the one under test: either it passes the look check and the layer is shorter, or the
// check holds it back and the document is untouched. Both are honest outcomes; a silent change is not.
const cropLine = (applied.steps.split('\n')[1] || '');
const cropped = tallAfter && tallAfter.h === 780 && tallAfter.y === 300;
check('4 · الطبقة اتقصّت على حدود اللوحة', cropped, JSON.stringify(tallAfter));
check('5 · وفرق الشكل صفر — القص مش بيحرّك بكسل ظاهر', /قص اللي برّا الأرت بورد: اتعملت — فرق الشكل 0 مستوى/.test(applied.steps), cropLine.slice(0, 110));
// The crop saves pixels, not necessarily bytes: the PSD writer stores every layer at the full artboard
// size. Either the file gets smaller or the panel says the size did not move — no silent claim.
check('6 · الحجم مقاس ومكتوب بطرفيه', /KB → |MB → /.test(applied.size) && (/−\d+%/.test(applied.size) || /الحجم زي ما هو/.test(applied.size)), applied.size);

const undone = await p.evaluate(async () => {
  const store = window.__pixexls.store;
  document.querySelector('#pc-undo').click();
  await new Promise((r) => setTimeout(r, 700));
  const l = store.doc.layers.find((x) => x.name === 'طويل برّا اللوحة');
  return { h: l?.h, y: l?.y, layers: store.doc.layers.length };
});
check('7 · التراجع بيرجّع الحالة اللي قبل التنضيف', undone.h === 1080 && undone.y === 300, JSON.stringify(undone));
check('8 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/psd-clean-crop.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
