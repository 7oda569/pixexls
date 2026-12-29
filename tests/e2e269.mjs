// Human-in-the-loop (req. 302): a proposal from the analyst waits in the review panel, every row
// can be left out, and the design does not change until the person presses apply.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(600);

// Three squares on one column plus one straggler: exactly the shape the alignment suggestion reads.
const built = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const mk = (name, x, y) => {
    const cv = document.createElement('canvas'); cv.width = 120; cv.height = 120;
    const g = cv.getContext('2d'); g.fillStyle = '#7c3aed'; g.fillRect(0, 0, 120, 120);
    store.addImageLayer(cv.toDataURL('image/png'), 120, 120, name);
    const l = store.doc.layers[store.doc.layers.length - 1];
    store.updateLayer(l.id, { x, y }, { commit: false });
    return l.id;
  };
  mk('a', 100, 100); mk('b', 100, 260); mk('c', 104, 420); mk('d', 260, 560);
  store.commit('test-setup');
  await new Promise((r) => setTimeout(r, 200));
  const before = store.doc.layers.map((l) => ({ name: l.name, x: Math.round(l.x) }));
  await window.__pixexls.shell.ui.openSheet('assistant');
  await new Promise((r) => setTimeout(r, 500));
  const quick = [...document.querySelectorAll('.sheet-body button')].find((b) => b.textContent.includes('حسّن المحاذاة'));
  quick?.click();
  await new Promise((r) => setTimeout(r, 700));
  return { before, staged: !!store.edits?.staged, rows: store.stagedEditRows().length, title: store.edits?.staged?.title || '' };
});
check('الاقتراح اتجهّز من غير ما يتطبّق', built.staged && built.rows >= 1, JSON.stringify(built));

const afterStage = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => ({ name: l.name, x: Math.round(l.x) })));
check('التصميم ما اتغيّرش بعد الاقتراح', JSON.stringify(afterStage) === JSON.stringify(built.before), JSON.stringify(afterStage));

const opened = await page.evaluate(async () => {
  window.__pixexls.store.bus.emit('sheet:open', 'review');
  await new Promise((r) => setTimeout(r, 600));
  const body = document.querySelector('.sheet-body');
  return {
    title: document.querySelector('#sheet-title')?.textContent?.trim() || '',
    boxes: body.querySelectorAll('[data-row]').length,
    checked: body.querySelectorAll('[data-row]:checked').length,
    hasApply: !!body.querySelector('#rv-apply'),
    hasDecline: !!body.querySelector('#rv-decline'),
    count: body.querySelector('#rv-count')?.textContent?.trim() || ''
  };
});
check('لوحة المراجعة بتفتح بالاقتراح', opened.boxes >= 1 && opened.hasApply && opened.hasDecline, JSON.stringify(opened));
check('كل الصفوف محددة في الأول', opened.checked === opened.boxes, opened.count);

// Leave the first row out, then apply: only the other rows may move.
const applied = await page.evaluate(async () => {
  const box = document.querySelector('[data-row="0"]');
  box.click();
  await new Promise((r) => setTimeout(r, 250));
  const count = document.querySelector('#rv-count').textContent.trim();
  const firstId = window.__pixexls.store.stagedEditRows()[0].layerId;
  const before = window.__pixexls.store.doc.layers.map((l) => ({ id: l.id, x: Math.round(l.x) }));
  document.querySelector('#rv-apply').click();
  await new Promise((r) => setTimeout(r, 700));
  const after = window.__pixexls.store.doc.layers.map((l) => ({ id: l.id, x: Math.round(l.x) }));
  const moved = after.filter((l, i) => l.x !== before[i].x).map((l) => l.id);
  const firstMoved = moved.includes(firstId);
  return { count, moved: moved.length, firstMoved, state: (document.querySelector('#rv-state') || document.querySelector('#rv-last'))?.textContent?.trim() || '', undoable: window.__pixexls.store.historyState().canUndo };
});
check('العدّاد بيقل لما نشيل صف', /^\d+\/\d+$/.test(applied.count), applied.count);
check('الصف اللي شيلناه ما اتحركش', applied.firstMoved === false, `moved ${applied.moved}`);
check('باقي الصفوف اتطبّقت', applied.moved >= 1, String(applied.moved));
check('النتيجة بتقول إنها خطوة واحدة في التاريخ', /خطوة واحدة|one history step/.test(applied.state) && applied.undoable, applied.state);

const declined = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const before = store.doc.layers.map((l) => ({ id: l.id, x: Math.round(l.x) }));
  store.stageSuggestion({ id: 't', kind: 'geometry', title: 'اقتراح تجربة', why: 'تجربة', confidence: 0.5, changes: [{ layerId: store.doc.layers[0].id, before: { x: store.doc.layers[0].x }, after: { x: 0 } }] });
  store.bus.emit('sheet:open', 'review');
  await new Promise((r) => setTimeout(r, 600));
  document.querySelector('#rv-decline').click();
  await new Promise((r) => setTimeout(r, 500));
  const after = store.doc.layers.map((l) => ({ id: l.id, x: Math.round(l.x) }));
  return { same: JSON.stringify(before) === JSON.stringify(after), staged: !!store.edits?.staged, body: document.querySelector('.sheet-body').textContent.includes('مفيش اقتراح') };
});
check('«ارفض الكل» بيسيب التصميم زي ما هو', declined.same && declined.staged === false, JSON.stringify(declined));
check('واللوحة بتقول مفيش اقتراح مستني', declined.body === true);
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => {
  const store = window.__pixexls.store;
  store.stageSuggestion({ id: 't2', kind: 'geometry', title: 'اقتراح تجربة', why: 'تجربة العرض', confidence: 0.5, changes: [{ layerId: store.doc.layers[0].id, before: { x: store.doc.layers[0].x }, after: { x: 0 } }] });
  store.bus.emit('sheet:open', 'review');
});
await wait(500);
await page.screenshot({ path: '/tmp/e2e269-review.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
