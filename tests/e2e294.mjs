// Asset search (reqs 242 and 243): queries read as measured properties, results ordered by match with
// their reason, and visual similarity as a real distance over colour histogram, shape and light.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

const setup = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const W = store.doc.width, H = store.doc.height;
  const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  const bgg = bg.getContext('2d'); bgg.fillStyle = '#ffffff'; bgg.fillRect(0, 0, W, H);
  store.addImageLayer(bg.toDataURL('image/png'), W, H, 'خلفية');
  const make = (w, h, paint, name) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); paint(g, w, h);
    store.addImageLayer(c.toDataURL('image/png'), w, h, name);
  };
  make(300, 300, (g, w, h) => { g.fillStyle = '#0b2a6b'; g.fillRect(0, 0, w, h); }, 'لوحة أزرق غامق');
  make(300, 300, (g, w, h) => { g.fillStyle = '#f28b1a'; g.fillRect(0, 0, w, h); }, 'لوحة برتقالي');
  make(400, 200, (g, w, h) => { g.fillStyle = '#7f7f7f'; g.fillRect(0, 0, w, h); }, 'شريط رمادي عريض');
  make(300, 300, (g, w, h) => { g.fillStyle = '#123a8c'; g.fillRect(0, 0, w, h); }, 'نسخة أزرق');
  store.commit('as-setup');
  await new Promise((r) => setTimeout(r, 700));
  return { layers: store.doc.layers.length };
});
check('التصميم فيه ٥ طبقات (خلفية + ٤ صور)', setup.layers === 5, String(setup.layers));

const engine = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/asset-index.js', location.href).href);
  const store = window.__pixexls.store;
  const index = m.indexAssets(store.doc);
  const byName = (q) => m.searchAssets(q, index).map((a) => a.name);
  const blue = index.find((a) => /أزرق غامق/.test(a.name));
  return {
    count: index.length,
    names: index.map((a) => a.name),
    blue: byName('أزرق'),
    orange: byName('برتقالي'),
    dark: byName('غامق'),
    wide: byName('عريض'),
    similar: m.similarAssets(index, blue.id, 5).map((a) => [a.name, a.score]),
    blueLight: blue.light,
    blueColours: blue.colours.map((c) => c.hex)
  };
});
check('الفهرس بيشيل الخلفية ويعدّ الصور', engine.count === 4 && !engine.names.some((n) => /خلفية/.test(n)), engine.names.join(' | '));
check('«أزرق» بيلاقي الأزرق قبل أي حاجة', /أزرق/.test(engine.blue[0] || ''), engine.blue.join(' | '));
check('«برتقالي» بيلاقي البرتقالي', /برتقالي/.test(engine.orange[0] || ''), engine.orange.join(' | '));
check('«غامق» بيرجّع الأغماق بس (سطوع مقاس)', engine.dark.length >= 1 && engine.dark.every((n) => !/برتقالي|رمادي/.test(n)), engine.dark.join(' | '));
check('«عريض» بيلاقي الشريط العريض', /عريض/.test(engine.wide[0] || ''), engine.wide.join(' | '));
check('الشبه بيرجّع النسخة الأزرق الأول بنسبة معقولة', /أزرق/.test(engine.similar[0]?.[0] || '') && engine.similar[0][1] >= 60 && engine.similar[0][1] > engine.similar[1][1], JSON.stringify(engine.similar.slice(0, 2)));

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('assetSearch');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const input = body.querySelector('#as-q');
  input.value = 'أزرق';
  body.querySelector('#as-go')?.click();
  await new Promise((r) => setTimeout(r, 700));
  const rows = [...body.querySelectorAll('#as-list li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  const state = body.querySelector('#as-state')?.textContent?.trim() || '';
  const similarBtn = body.querySelector('[data-as-similar]');
  similarBtn?.click();
  await new Promise((r) => setTimeout(r, 800));
  const similarRows = [...body.querySelectorAll('#as-list li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  const title = body.querySelector('#as-title')?.textContent?.trim() || '';
  return { rows, state, similarRows, title };
});
check('اللوحة بتعرض النتايج بسبب المطابقة', panel.rows.some((r) => /أزرق/.test(r) && /#/.test(r)), panel.rows[0]?.slice(0, 90));
check('وبتقول كام نتيجة من كام أصل', /\d/.test(panel.state) && /أصل/.test(panel.state), panel.state);
check('وزرار «شبه ده» بيلاقي الشبه بترتيبه', /شبه/.test(panel.title) && panel.similarRows.length >= 2 && /نقطة/.test(panel.similarRows[0]), panel.title + ' · ' + panel.similarRows[0]?.slice(0, 70));

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'شبيه';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«شبيه» في البحث بيلاقي اللوحة', search.some((l) => /الأصول/.test(l)), search.join(' | '));

const dupes = await page.evaluate(() => {
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
});
check('مفيش معرّفات مكرّرة', dupes.length === 0, dupes.slice(0, 4).join(','));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
