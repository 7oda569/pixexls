// Approvals (req. 100): the review level per category is stored and honoured, and every decision
// is written to a log the person can read and clear.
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
await page.setViewport({ width: 390, height: 844, isMobile: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(600);

const panel = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('approvals');
  await new Promise((r) => setTimeout(r, 500));
  const body = document.querySelector('.sheet-body');
  return {
    title: document.querySelector('#sheet-title')?.textContent?.trim() || '',
    cats: body.querySelectorAll('[data-cat]').length,
    on: [...body.querySelectorAll('[data-cat].on')].map((b) => b.dataset.cat + ':' + b.dataset.level),
    hasLog: body.textContent.includes('سجل الموافقات'),
    hasClear: !!body.querySelector('#ap-clear')
  };
});
check('لوحة الموافقات بتفتح', panel.title.includes('موافق') && panel.cats === 8, JSON.stringify(panel));
check('الافتراضي «راجعني دايمًا» في الأربع فئات', panel.on.length === 4 && panel.on.every((x) => x.endsWith(':always')), panel.on.join(' | '));
check('وفيها سجل + زرار مسح', panel.hasLog && panel.hasClear);

const applied = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  store.stageSuggestion({ id: 't', kind: 'geometry', title: 'اقتراح تجربة', why: 'تجربة', confidence: 0.5, changes: [{ layerId: store.doc.layers[0].id, before: { x: store.doc.layers[0].x }, after: { x: 12 } }] });
  store.bus.emit('sheet:open', 'review');
  await new Promise((r) => setTimeout(r, 600));
  document.querySelector('#rv-apply').click();
  await new Promise((r) => setTimeout(r, 500));
  return JSON.parse(localStorage.getItem('pixexls.approvals.v1') || '{}').log || [];
});
check('التطبيق بيتكتب في السجل', applied.length === 1 && applied[0].decision === 'applied', JSON.stringify(applied[0] || null));
check('وبيحفظ عدد الصفوف والوقت', applied[0]?.rows === 1 && typeof applied[0]?.at === 'number', JSON.stringify({ rows: applied[0]?.rows, at: applied[0]?.at }));

const declined = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  store.stageSuggestion({ id: 't2', kind: 'geometry', title: 'اقتراح مرفوض', why: 'تجربة', confidence: 0.4, changes: [{ layerId: store.doc.layers[0].id, before: { x: store.doc.layers[0].x }, after: { x: 0 } }] });
  store.bus.emit('sheet:open', 'review');
  await new Promise((r) => setTimeout(r, 600));
  document.querySelector('#rv-decline').click();
  await new Promise((r) => setTimeout(r, 400));
  return JSON.parse(localStorage.getItem('pixexls.approvals.v1') || '{}').log || [];
});
check('الرفض بيتكتب كمان', declined.length === 2 && declined[0].decision === 'declined', declined.map((r) => r.decision).join(','));

const levels = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('approvals');
  await new Promise((r) => setTimeout(r, 500));
  const btn = document.querySelector('[data-cat="geometry"][data-level="risky"]');
  btn.click();
  await new Promise((r) => setTimeout(r, 300));
  const saved = JSON.parse(localStorage.getItem('pixexls.approvals.v1') || '{}');
  const state = document.querySelector('#ap-state')?.textContent?.trim() || '';
  const { needsReview } = await import(new URL('js/engines/approvals.js', location.href).href);
  return {
    level: saved.levels?.geometry,
    on: document.querySelector('[data-cat="geometry"][data-level="risky"]')?.classList.contains('on'),
    state,
    simple: needsReview({ kind: 'geometry', changes: [{ after: { x: 5 } }] }).review,
    risky: needsReview({ kind: 'image', changes: [{ after: { ops: [] } }] }).review
  };
});
check('المستوى بيتحفظ ويتحدد في الواجهة', levels.level === 'risky' && levels.on === true, JSON.stringify({ l: levels.level, on: levels.on }));
check('الاقتراح البسيط بيعدّي في وضع «الخطير بس»', levels.simple === false, String(levels.simple));
check('والخطير بيفضل بيتستنى', levels.risky === true, String(levels.risky));

const logView = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('approvals');
  await new Promise((r) => setTimeout(r, 500));
  const rows = document.querySelectorAll('#ap-log li').length;
  document.querySelector('#ap-clear').click();
  await new Promise((r) => setTimeout(r, 500));
  const saved = JSON.parse(localStorage.getItem('pixexls.approvals.v1') || '{}');
  return { rows, after: (saved.log || []).length, levelKept: saved.levels?.geometry };
});
check('السجل بيظهر قرارين في اللوحة', logView.rows === 2, String(logView.rows));
check('«امسح السجل» بيمسح القرارات وبيسيب المستويات', logView.after === 0 && logView.levelKept === 'risky', JSON.stringify(logView));

const honours = await page.evaluate(async () => {
  // With geometry on "risky only", the analyst applies a plain alignment itself and says so.
  localStorage.setItem('pixexls.approvals.v1', JSON.stringify({ levels: { geometry: 'risky', text: 'always', image: 'always', destructive: 'always' }, log: [] }));
  const store = window.__pixexls.store;
  const mk = (n, x, y) => {
    const cv = document.createElement('canvas'); cv.width = 120; cv.height = 120;
    const g = cv.getContext('2d'); g.fillStyle = '#7c3aed'; g.fillRect(0, 0, 120, 120);
    store.addImageLayer(cv.toDataURL('image/png'), 120, 120, n);
    const l = store.doc.layers[store.doc.layers.length - 1];
    store.updateLayer(l.id, { x, y }, { commit: false });
  };
  mk('p1', 100, 100); mk('p2', 100, 260); mk('p3', 104, 420); mk('p4', 260, 560);
  store.commit('setup');
  await new Promise((r) => setTimeout(r, 200));
  await window.__pixexls.shell.ui.openSheet('assistant');
  await new Promise((r) => setTimeout(r, 500));
  [...document.querySelectorAll('.sheet-body button')].find((b) => b.textContent.includes('حسّن المحاذاة'))?.click();
  await new Promise((r) => setTimeout(r, 900));
  return {
    title: document.querySelector('#sheet-title')?.textContent?.trim() || '',
    text: document.querySelector('.sheet-body')?.textContent || '',
    staged: !!store.edits?.staged,
    log: JSON.parse(localStorage.getItem('pixexls.approvals.v1') || '{}').log || []
  };
});
check('في وضع «الخطير بس» المحاذاة بتتطبّق من غير لوحة مراجعة', !honours.title.includes('مراجعة') && honours.text.includes('اتطبّق'), honours.title);
check('ومفيش اقتراح معلّق بعدها', honours.staged === false, String(honours.staged));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => {
  const store = window.__pixexls.store;
  store.stageSuggestion({ id: 't3', kind: 'geometry', title: 'محاذاة العنوان والشعار', why: '٢ طبقة بعيدة عن عمود واحد', confidence: 0.8, changes: [{ layerId: store.doc.layers[0].id, before: { x: 100 }, after: { x: 96 } }] });
  store.bus.emit('sheet:open', 'review');
  await new Promise((r) => setTimeout(r, 400));
  document.querySelector('#rv-apply')?.click();
  await new Promise((r) => setTimeout(r, 400));
  await window.__pixexls.shell.ui.openSheet('approvals');
});
await wait(600);
await page.screenshot({ path: '/tmp/e2e270-approvals.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
