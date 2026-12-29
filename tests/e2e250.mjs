// Smart layout, the reviewer's case (req. 49): 11 layers on 1080×1920, row, gap 40 — everything has to
// land inside the artboard, the order has to follow the layers panel, the background must not move, and
// a resize has to replay the layout instead of leaving layers at their old absolute positions.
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
await wait(600);

const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.newDocument({ name: 'مراجعة', width: 1080, height: 1920, background: 'transparent' });
  const ids = [];
  for (let i = 0; i < 11; i += 1) {
    const l = store.addLayer('shape', { name: `طبقة ${i + 1}`, shape: 'rect' });
    store.updateLayer(l.id, { x: 40 + i * 60, y: 100 + i * 120, w: i < 4 ? 900 : 648, h: 200, fill: '#4FD1C5' }, { label: 's', coalesce: false });
    ids.push(l.id);
  }
  const backdrop = store.addLayer('shape', { name: 'خلفية' });
  store.updateLayer(backdrop.id, { x: 0, y: 0, w: 1080, h: 1920, fill: '#101820' }, { label: 'bg', coalesce: false });
  store.sendToBack?.(backdrop.id);
  store.selectedLayerIds = [...ids, backdrop.id];
  store.bus.emit('selection:changed');
  return { ids, backdrop: backdrop.id, layers: store.doc.layers.length, top: store.doc.layers[0].id };
});
check('١١ طبقة + خلفية اتجهزوا', setup.ids.length === 11, `${setup.layers} طبقة`);

await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('smartLayout');
  await new Promise((r) => setTimeout(r, 350));
  document.querySelector('#slx-modes [data-mode="row"]').click();
  document.querySelector('#slx-gap').value = '40';
  document.querySelector('#slx-pad').value = '0';
  document.querySelector('#slx-apply').click();
  await new Promise((r) => setTimeout(r, 350));
});

const applied = await page.evaluate((ids) => {
  const { store } = window.__pixexls;
  const ls = ids.map((id) => store.doc.layers.find((l) => l.id === id));
  const right = Math.max(...ls.map((l) => l.x + l.w));
  const bottom = Math.max(...ls.map((l) => l.y + l.h));
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let bad = 0;
  for (let i = 0; i < ls.length; i += 1) for (let j = i + 1; j < ls.length; j += 1) if (overlap(ls[i], ls[j])) bad += 1;
  const firstRow = ls.filter((l) => l.y === Math.min(...ls.map((x) => x.y)));
  return {
    right, bottom, bad, docW: store.doc.width, docH: store.doc.height,
    leftMost: Math.min(...ls.map((l) => l.x)),
    // The layers panel lists the stack top-first, so the top card is the LAST layer in doc.layers.
    topId: store.doc.layers.filter((l) => ids.includes(l.id)).at(-1)?.id, firstRowRightId: firstRow.sort((a, b) => b.x - a.x)[0].id,
    status: document.querySelector('#slx-status')?.textContent?.trim() || ''
  };
}, setup.ids);
check('مفيش طبقة بره الكانفس', applied.right <= applied.docW + 1 && applied.bottom <= applied.docH + 1, `أقصى يمين ${Math.round(applied.right)}/${applied.docW} · أقصى تحت ${Math.round(applied.bottom)}/${applied.docH}`);
check('مفيش تراكب', applied.bad === 0, `${applied.bad} تراكب`);
check('مفيش طبقة في سالب', applied.leftMost >= 0, `${Math.round(applied.leftMost)}`);
check('الترتيب تابع للوحة الطبقات (الأعلى = اليمين)', applied.firstRowRightId === applied.topId, `${applied.firstRowRightId} vs ${applied.topId}`);
check('اللوحة قالت اللي حصل', /اتظبطت|اتصغّرت/.test(applied.status), applied.status.slice(0, 70));

const backdrop = await page.evaluate((id) => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.id === id);
  return { x: l.x, y: l.y, w: l.w, h: l.h };
}, setup.backdrop);
check('الخلفية ما اتحركتش', backdrop.x === 0 && backdrop.y === 0 && backdrop.w === 1080 && backdrop.h === 1920, JSON.stringify(backdrop));

const resized = await page.evaluate((ids) => {
  const { store } = window.__pixexls;
  const snap = () => ids.map((id) => { const l = store.doc.layers.find((x) => x.id === id); return [l.x, l.y]; });
  const before = snap();
  store.resizeCanvas(9000, 1200);
  const wide = snap();
  const wideRight = Math.max(...ids.map((id) => { const l = store.doc.layers.find((x) => x.id === id); return l.x + l.w; }));
  store.resizeCanvas(1080, 1920);
  const back = snap();
  const backRight = Math.max(...ids.map((id) => { const l = store.doc.layers.find((x) => x.id === id); return l.x + l.w; }));
  return { moved: JSON.stringify(before) !== JSON.stringify(wide), wideRight, backRight, docW: store.doc.width };
}, setup.ids);
check('تغيير المقاس بيعيد التخطيط فعلاً', resized.moved, JSON.stringify(resized));
check('بعد التكبير كله جوه اللوحة', resized.wideRight <= 9000 + 1, `${Math.round(resized.wideRight)}/9000`);
check('وبعد الرجوع كله جوه اللوحة', resized.backRight <= 1081, `${Math.round(resized.backRight)}/1080`);

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.evaluate(async () => { window.__pixexls.shell.ui.openSheet('smartLayout'); });
await wait(400);
await page.screenshot({ path: '/tmp/e2e250-smart-layout.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
