// «نضّف الملف» from the interface: the report is read before anything moves, the cleanup removes only
// what it named, the PSD really gets smaller, and one press puts the document back.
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

// a document with two hidden layers, one layer outside the artboard, and one locked hidden layer
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(500);
  const store = window.__pixexls.store;
  const paint = () => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 400;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 400, 400); g.addColorStop(0, '#246'); g.addColorStop(1, '#fb9');
    x.fillStyle = g; x.fillRect(0, 0, 400, 400);
    for (let i = 0; i < 800; i += 1) { x.fillStyle = `rgba(${Math.random() * 255 | 0},${Math.random() * 255 | 0},${Math.random() * 255 | 0},.6)`; x.fillRect(Math.random() * 400, Math.random() * 400, 4, 4); }
    return c.toDataURL('image/png');
  };
  store.addImageLayer(paint(), 400, 400, 'ظاهر');
  for (let i = 0; i < 2; i += 1) {
    const l = store.addImageLayer(paint(), 400, 400, `مخفي ${i + 1}`);
    l.visible = false;
  }
  const locked = store.addImageLayer(paint(), 400, 400, 'مقفول مخفي');
  locked.visible = false; locked.locked = true;
  store.commit('setup', { coalesce: false });
  await w(600);
  await window.__pixexls.ui.openSheet('psdClean'); await w(900);
});

const report = await p.evaluate(() => ({
  hidden: document.querySelector('#pc-summary')?.textContent || '',
  apply: !!document.querySelector('#pc-apply'),
  undoHidden: document.querySelector('#pc-undo')?.hidden,
  body: document.body.innerText.slice(0, 400)
}));
check('1 · الشيت بيفتح من القائمة', report.apply === true);
check('2 · التقرير بيقول عدد الطبقات المخفية (٢ مش ٣ — المقفولة مستثناة)', /2 طبقة مخفية|2 hidden layers/.test(report.hidden), report.hidden.slice(0, 90));
check('3 · وبيقول إن المقفول مش هيتلمس', /مقفولة|locked|kept/.test(report.hidden), report.hidden.slice(-90));
check('4 · والتراجع مخفي قبل التنفيذ', report.undoHidden === true);

const applied = await p.evaluate(async () => {
  const store = window.__pixexls.store;
  const before = store.doc.layers.length;
  document.querySelector('#pc-apply').click();
  const t0 = Date.now();
  let after = before; let size = '';
  while (Date.now() - t0 < 30000) {
    await new Promise((r) => setTimeout(r, 400));
    after = store.doc.layers.length;
    size = document.querySelector('#pc-size')?.textContent || '';

    if (after !== before && size) break;
    if (document.querySelector('#pc-state')?.textContent?.includes('اتشال')) break;
  }
  return { before, after, size, steps: document.querySelector('#pc-steps')?.innerText || '', undoHidden: document.querySelector('#pc-undo')?.hidden, state: document.querySelector('#pc-state')?.textContent || '' };
});
check('5 · التنفيذ شال الطبقتين المخفيتين بس', applied.before - applied.after === 2, `${applied.before} → ${applied.after}`);
check('6 · والمقفول فضل مكانه', applied.after >= 2, applied.state.slice(0, 60));
check('7 · والحجم اتقاس قبل/بعد', /\d+\s*(KB|MB)/.test(applied.size) && applied.size.includes('%'), JSON.stringify(applied.size));
check('8 · والتراجع بقى ظاهر', applied.undoHidden === false);
const stepLines = applied.steps.split('\n').filter(Boolean);
check('9 · كل خطوة مكتوبة بفرق الشكل بتاعها', stepLines.length === 2, stepLines.join(' | ').slice(0, 160));
check('10 · الخطوة اللي عدّت جوّه الحد ومفيش بكسل اتغيّر', /اتعملت.*0 مستوى/.test(applied.steps), (stepLines[0] || '').slice(0, 120));
check('11 · والحد مكتوب بالطرفين في سطر الحالة', /0\.5 مستوى/.test(applied.state) && /0\.1%/.test(applied.state), applied.state.slice(0, 120));

const undone = await p.evaluate(async () => {
  const store = window.__pixexls.store;
  document.querySelector('#pc-undo').click();
  await new Promise((r) => setTimeout(r, 700));
  return { layers: store.doc.layers.length, state: document.querySelector('#pc-state')?.textContent || '' };
});
check('12 · التراجع رجّع كل حاجة', undone.layers === applied.before, `${undone.layers} طبقة · ${undone.state.slice(0, 40)}`);
check('13 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/psd-clean.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
