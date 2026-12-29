// Opening a project from a file (req. 142/271): a dropped JSON file opens as a project, an old-version
// file is migrated on the way in, and the user is told. This is the path a reviewer can use by hand.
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

const dropped = await page.evaluate(async () => {
  const old = {
    id: 'legacy-drop',
    name: 'من ملف',
    width: 900,
    height: 700,
    background: 'white',
    layers: [
      { id: 'x1', type: 'text', x: 30, y: 30, w: 400, h: 90, text: 'عنوان من ملف', fill: '#2233ff', fontSize: 54 },
      { id: 'x2', type: 'raster', x: 0, y: 0, w: 900, h: 700 }
    ]
  };
  // A bare document (no wrapper) — the shape a hand edit or an older export produces.
  const file = new File([JSON.stringify(old)], 'project.json', { type: 'application/json' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const ev = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
  window.dispatchEvent(ev);
  for (let i = 0; i < 60 && !(window.__pixexls.store.doc?.name === 'من ملف'); i += 1) await new Promise((r) => setTimeout(r, 100));
  await new Promise((r) => setTimeout(r, 300));
  const { store } = window.__pixexls;
  const t = document.querySelector('#toast');
  return {
    name: store.doc.name,
    layers: store.doc.layers.length,
    text: store.doc.layers[0]?.text,
    color: store.doc.layers[0]?.color,
    size: store.doc.layers[0]?.size,
    version: store.doc.version,
    migration: store.doc.migration,
    toast: (t?.textContent || '').trim(),
    saved: (await store.listProjects()).some((p) => p.name === 'من ملف')
  };
});
check('ملف مشروع مسحوب على الشاشة بيفتح', dropped.name === 'من ملف' && dropped.layers === 2, JSON.stringify({ name: dropped.name, layers: dropped.layers }));
check('الملف القديم اترقّى عند الفتح', dropped.version >= 2 && !!dropped.migration, JSON.stringify(dropped.migration));
check('النص رجع بلونه وحجمه بعد الترقية', dropped.text === 'عنوان من ملف' && dropped.color === '#2233ff' && dropped.size === 54, JSON.stringify({ c: dropped.color, s: dropped.size }));
check('المستخدم اتبلغ إن الملف اترقّى', /أقدم|اترقّى/.test(dropped.toast), dropped.toast.slice(0, 60));
check('المشروع اتحفظ في القائمة', dropped.saved, String(dropped.saved));

const bad = await page.evaluate(async () => {
  const before = window.__pixexls.store.doc.name;
  const file = new File(['not json at all'], 'notes.txt', { type: 'text/plain' });
  const dt = new DataTransfer();
  dt.items.add(file);
  window.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  await new Promise((r) => setTimeout(r, 400));
  return { before, after: window.__pixexls.store.doc.name, toast: (document.querySelector('#toast')?.textContent || '').trim() };
});
check('ملف مش مشروع ما بيكسرش اللي مفتوح', bad.before === bad.after, JSON.stringify(bad));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.screenshot({ path: '/tmp/e2e264-drop.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
