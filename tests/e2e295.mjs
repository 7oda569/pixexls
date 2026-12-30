// Pattern library (req. 244): each pattern lands as real named layers sized to the document, one undo
// takes it back, and the panel says what it added.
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
  store.commit('pt-setup');
  await new Promise((r) => setTimeout(r, 400));
  return { layers: store.doc.layers.length, w: store.doc.width, h: store.doc.height };
});

const engine = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/pattern-library.js', location.href).href);
  const store = window.__pixexls.store;
  const out = {};
  for (const p of m.PATTERNS) {
    const before = store.doc.layers.length;
    const res = m.insertPattern(store, p.id);
    const added = store.doc.layers.slice(before);
    out[p.id] = {
      ok: res.ok,
      added: res.added,
      names: added.map((l) => l.name),
      inside: added.every((l) => l.x >= 0 && l.y >= 0 && l.x + l.w <= store.doc.width + 1 && l.y + l.h <= store.doc.height + 1),
      types: added.map((l) => l.type)
    };
  }
  const total = store.doc.layers.length;
  const undone = store.undo();
  return { out, total, undone, afterUndo: store.doc.layers.length, count: m.PATTERNS.length };
});
check('المكتبة فيها ٦ أنماط', engine.count === 6, String(engine.count));
check('كل نمط بيضيف طبقات حقيقية بأسماء', Object.values(engine.out).every((p) => p.ok && p.added > 0 && p.names.every((n) => !!n)), Object.entries(engine.out).map(([k, v]) => `${k}:${v.added}`).join(' · '));
check('وكلها جوّه حدود المستند', Object.values(engine.out).every((p) => p.inside), Object.entries(engine.out).filter(([, v]) => !v.inside).map(([k]) => k).join(',') || 'all inside');
check('الأنماط فيها شكل ونص فعلاً', engine.out.hero.types.includes('shape') && engine.out.hero.types.includes('text') && engine.out.form.types.filter((t) => t === 'shape').length >= 3, engine.out.form.types.join(','));
check('تراجع واحد بيرجّع النمط الأخير كله', engine.undone === true && engine.afterUndo === engine.total - engine.out.footer.added, `${engine.total} → ${engine.afterUndo}`);

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('patterns');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const cards = [...body.querySelectorAll('[data-pt-add]')].map((b) => b.dataset.ptAdd);
  const before = window.__pixexls.store.doc.layers.length;
  body.querySelector('[data-pt-add="card"]')?.click();
  await new Promise((r) => setTimeout(r, 1300));
  const cardOut = body.querySelector('[data-pt-out="card"]');
  const result = cardOut?.textContent?.trim() || '';
  const state = body.querySelector('#pt-state')?.textContent?.trim() || '';
  const rRect = cardOut?.getBoundingClientRect();
  const stateVisible = !!rRect && rRect.top >= 0 && rRect.bottom <= window.innerHeight;
  const previewShown = !!cardOut?.querySelector('canvas');
  const store = window.__pixexls.store;
  const names = store.doc.layers.slice(before).map((l) => l.name);
  const cats = [...body.querySelectorAll('[data-pt-cat]')].map((b) => b.textContent.trim());
  const nav = body.querySelector('[data-pt-cat="navigation"]');
  nav?.click();
  await new Promise((r) => setTimeout(r, 600));
  const afterFilter = [...body.querySelectorAll('[data-pt-add]')].map((b) => b.dataset.ptAdd);
  return { cards, result, state, names, cats, afterFilter, stateVisible, previewShown };
});
check('اللوحة بتعرض الأنماط الستة', panel.cards.length === 6, panel.cards.join(','));
check('والفلتر بيقلّل القايمة', panel.afterFilter.length === 2 && panel.afterFilter.every((id) => ['navbar', 'footer'].includes(id)), panel.afterFilter.join(','));
check('وزرار الإدخال بيضيف طبقات بأسمائها', panel.names.length === 4 && panel.names.every((n) => /بطاقة/.test(n)), panel.names.join(' | '));
check('وبيقول كام طبقة اتضافت', /اتضاف/.test(panel.result) && /\d/.test(panel.result), panel.result);
check('والتأكيد ظاهر تحت الزرار من غير تمرير', panel.stateVisible && /اتضاف/.test(panel.result), panel.result);
check('والمعاينة بتترسم فعلًا', panel.previewShown, String(panel.previewShown));

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'نمط';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«نمط» في البحث بيلاقي المكتبة', search.some((l) => /الأنماط/.test(l)), search.join(' | '));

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
