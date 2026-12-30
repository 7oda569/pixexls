// Improvement suggestions and result review (reqs 24 and 25): every suggestion comes from a measured
// number, its button really changes the design, the panel measures again and shows before → after,
// and the change can be taken back.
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
await page.setViewport({ width: 1280, height: 860 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

const openPanel = () => page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  await new Promise((r) => setTimeout(r, 200));
  const image = [...document.querySelectorAll('[data-menu]')].find((b) => /صورة|Image/.test(b.textContent));
  image?.click();
  await new Promise((r) => setTimeout(r, 250));
  const row = [...document.querySelectorAll('.menu-pop button, .menu-pop [data-mi]')].find((b) => /اقتراحات|Suggestions/.test(b.textContent));
  const had = !!row;
  row?.click();
  await new Promise((r) => setTimeout(r, 900));
  return { had, title: document.querySelector('#sheet-title')?.textContent?.trim() || '' };
});

await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const cv = document.createElement('canvas'); cv.width = 400; cv.height = 400;
  const g = cv.getContext('2d');
  g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, 400, 400);
  store.addImageLayer(cv.toDataURL('image/png'), 400, 400, 'flat');
  store.commit('setup');
  await new Promise((r) => setTimeout(r, 500));
});
const opened = await openPanel();
check('اللوحة في قائمة «صورة» وبتفتح', opened.had && /اقتراح|Suggest/.test(opened.title), opened.title);

const flat = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  const cards = [...body.querySelectorAll('#imp-list > div')].map((d) => d.textContent.replace(/\s+/g, ' ').trim());
  const btns = [...body.querySelectorAll('[data-imp-apply]')].map((b) => b.textContent.trim());
  const store = window.__pixexls.store;
  const layer = store.doc.layers.find((l) => l.name === 'flat') || store.doc.layers[store.doc.layers.length - 1];
  const beforeTint = JSON.stringify(layer.gradientTint || null);
  body.querySelector('[data-imp-apply="0"]')?.click();
  await new Promise((r) => setTimeout(r, 900));
  const live = store.doc.layers.find((l) => l.name === 'flat') || layer;
  const afterTint = JSON.stringify(live.gradientTint || null);
  const review = body.querySelector('#imp-review')?.textContent?.replace(/\s+/g, ' ').trim() || '';
  const reviewVisible = body.querySelector('#imp-review-group')?.hidden === false;
  const state = body.querySelector('#imp-state')?.textContent?.trim() || '';
  const mod = await import(new URL('js/engines/improvements.js', location.href).href);
  const mm = mod.measureDesign(store);
  const afterBands = mm.ok ? mm.lighting : {};
  return { cards, btns, beforeTint, afterTint, review, reviewVisible, state, afterBands };
});
check('فيه اقتراح للإضاءة المسطّحة ومعاه رقمها', flat.cards.some((c) => /مسطّح|Flat|وسط|midtone/i.test(c) && /\d+%/.test(c)), flat.cards[0]?.slice(0, 110));
check('والاقتراح معاه زرار تنفيذ', flat.btns.length > 0, flat.btns.join(' | '));
check('الزرار غيّر الطبقة فعلًا (تدرّج حقيقي)', flat.beforeTint === 'null' && /from/.test(flat.afterTint), `${flat.beforeTint} → ${flat.afterTint}`);
check('وبعد التنفيذ ظهرت مراجعة النتيجة بأرقام اتغيّرت', flat.reviewVisible === true && /قبل/.test(flat.review) && /أحسن|أوحش/.test(flat.review), flat.review.slice(0, 170));
check('والنتيجة فعلًا فيها ضوء وظل بعد التدرّج (مش وعد فاضي)', flat.afterBands.midtones < 100 && (flat.afterBands.shadows + flat.afterBands.highlights) >= 20, JSON.stringify(flat.afterBands));
check('والحالة بتقول اتنفّذ على إيه', /اتنفّذ|Applied/.test(flat.state), flat.state);

const revert = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  body.querySelector('#imp-revert')?.click();
  await new Promise((r) => setTimeout(r, 600));
  const store = window.__pixexls.store;
  const layer = store.doc.layers.find((l) => l.name === 'flat') || store.doc.layers[store.doc.layers.length - 1];
  return { tint: JSON.stringify(layer.gradientTint || null), state: body.querySelector('#imp-state')?.textContent?.trim() || '' };
});
check('وزرار «رجّع» بيرجّع التغيير', revert.tint === 'null', `${revert.tint} · ${revert.state}`);

const sat = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const cv = document.createElement('canvas'); cv.width = 400; cv.height = 400;
  const g = cv.getContext('2d');
  g.fillStyle = '#ff2020'; g.fillRect(0, 0, 400, 200);
  g.fillStyle = '#20d020'; g.fillRect(0, 200, 400, 200);
  store.addImageLayer(cv.toDataURL('image/png'), 400, 400, 'sat');
  store.commit('setup2');
  await new Promise((r) => setTimeout(r, 500));
  window.__pixexls.shell.ui.closeSheet?.();
  await new Promise((r) => setTimeout(r, 250));
  window.__pixexls.shell.ui.openSheet('improvements');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const cards = [...body.querySelectorAll('#imp-list > div')].map((d) => d.textContent.replace(/\s+/g, ' ').trim());
  const idx = cards.findIndex((c) => /تشبع|saturation/i.test(c));
  const applied = idx >= 0;
  if (applied) {
    body.querySelector(`[data-imp-apply="${idx}"]`)?.click();
    await new Promise((r) => setTimeout(r, 900));
  }
  const review = body.querySelector('#imp-review')?.textContent?.replace(/\s+/g, ' ').trim() || '';
  return { cards, idx, applied, review };
});
check('فيه اقتراح للتشبع العالي', sat.applied === true, sat.cards.map((c) => c.slice(0, 40)).join(' | '));
check('والمراجعة بتعرض قبل/بعد بالكلمة والرقم وحكم بالكلمة', /قبل/.test(sat.review) && /بعد/.test(sat.review) && /(أحسن|أوحش)/.test(sat.review) && /\d/.test(sat.review), sat.review.slice(0, 170));

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'اقتراح';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«اقتراح» في البحث بيلاقي اللوحة', search.some((l) => /اقتراح/.test(l)), search.join(' | '));

const dupes = await page.evaluate(() => {
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
});
check('مفيش معرّفات مكرّرة في الصفحة', dupes.length === 0, dupes.slice(0, 4).join(','));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
