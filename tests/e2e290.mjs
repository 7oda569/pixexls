// Design tokens (req. 54): tokens measured from the design itself, applied back to the layers with a
// button, and exported as CSS and design-tokens JSON.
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
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#1f2937'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#e8b464'; g.fillRect(0, 300, W, 120);
  store.addImageLayer(cv.toDataURL('image/png'), W, H, 'خلفية');
  store.addLayer('shape', { name: 'مربع أ', shape: 'rect', fill: '#e8b464', radius: 24, w: 120, h: 120, x: 13, y: 13 });
  store.addLayer('shape', { name: 'مربع ب', shape: 'rect', fill: '#3b82f6', radius: 12, w: 120, h: 120, x: 101, y: 61 });
  store.addLayer('text', { name: 'عنوان', text: 'عنوان', size: 40, x: 40, y: 500 });
  store.addLayer('text', { name: 'نص', text: 'نص', size: 24, x: 40, y: 600 });
  store.addLayer('text', { name: 'نص تاني', text: 'نص تاني', size: 40, x: 40, y: 700 });
  store.commit('tk-setup');
  await new Promise((r) => setTimeout(r, 600));
  return { layers: store.doc.layers.length };
});
check('التصميم اتجهّز (٦ طبقات)', setup.layers === 6, String(setup.layers));

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('tokens');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  body.querySelector('#tk-build')?.click();
  await new Promise((r) => setTimeout(r, 900));
  const sections = [...body.querySelectorAll('#tk-sections > div')].map((d) => d.textContent.replace(/\s+/g, ' ').trim());
  const state = body.querySelector('#tk-state')?.textContent?.trim() || '';
  const store = window.__pixexls.store;
  return { sections, state, tokens: store.doc.tokens ? JSON.parse(JSON.stringify(store.doc.tokens)) : null };
});
check('التوكنز اتستخرجت واتحفظت مع المستند', !!panel.tokens && panel.tokens.colours.length > 0, JSON.stringify(panel.tokens?.colours?.slice(0, 2)));
check('فيها ألوان بنِسَبها', panel.sections.some((s) => /#[0-9a-f]{6}/i.test(s) && /%/.test(s)), panel.sections[0]?.slice(0, 80));
check('وفيها مقاسات النص الفعلية (٢٤ و٤٠)', panel.tokens.type.map((t) => t.value).join(',') === '24,40', JSON.stringify(panel.tokens.type));
check('وفيها أنصاف أقطار الأشكال (١٢ و٢٤)', panel.tokens.radius.map((r) => r.value).join(',') === '12,24', JSON.stringify(panel.tokens.radius));
check('والمسافات مقاسة بأساس من التصميم', panel.tokens.base > 0 && panel.tokens.measuredGaps > 0, `base ${panel.tokens.base} · gaps ${panel.tokens.measuredGaps}`);
check('والحالة بتعدّ التوكنز', /لون/.test(panel.state) && /مقاس/.test(panel.state), panel.state);

const applied = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  const store = window.__pixexls.store;
  body.querySelector('#tk-apply-space')?.click();
  await new Promise((r) => setTimeout(r, 800));
  const spaceResult = body.querySelector('#tk-result')?.textContent?.trim() || '';
  const unit = store.doc.tokens.base;
  const art = store.doc.layers.filter((l) => l.name !== 'خلفية' && l.visible);
  const offGrid = art.filter((l) => l.x % unit !== 0 || l.y % unit !== 0).map((l) => `${l.name}:${l.x},${l.y}`);
  body.querySelector('#tk-apply-type')?.click();
  await new Promise((r) => setTimeout(r, 800));
  const typeResult = body.querySelector('#tk-result')?.textContent?.trim() || '';
  const sizes = store.doc.layers.filter((l) => l.type === 'text').map((l) => l.size);
  const backdrop = store.doc.layers.find((l) => l.name === 'خلفية');
  return { spaceResult, offGrid, typeResult, sizes, unit, backdrop: { x: backdrop.x, y: backdrop.y } };
});
check('زرار المسافات حرّك الطبقات على الشبكة', applied.offGrid.length === 0, applied.offGrid.join(' | ') || `unit ${applied.unit}`);
check('والخلفية متحركتش', applied.backdrop.x === 0 && applied.backdrop.y === 0, JSON.stringify(applied.backdrop));
check('وبيقول كام طبقة اتحركت', /اتحرّك|already|خلاص/.test(applied.spaceResult) && /\d/.test(applied.spaceResult), applied.spaceResult);
check('وزرار النص ظبّط المقاسات', applied.sizes.every((s) => s % 8 === 0) && /\d/.test(applied.typeResult), `${applied.sizes.join(',')} · ${applied.typeResult}`);

const exported = await page.evaluate(async () => {
  const mod = await import(new URL('js/engines/design-tokens.js', location.href).href);
  const tokens = window.__pixexls.store.doc.tokens;
  const css = mod.tokensToCss(tokens);
  const json = JSON.parse(mod.tokensToJson(tokens));
  return {
    css,
    cssTokens: (css.match(/--/g) || []).length,
    jsonKeys: Object.keys(json).length,
    jsonFirst: json[Object.keys(json)[0]],
    hasRoot: /^:root \{/.test(css)
  };
});
check('تصدير CSS فيه :root وكل التوكنز', exported.hasRoot && exported.cssTokens >= 8, `${exported.cssTokens} tokens`);
check('تصدير JSON بصيغة design-tokens ($type/$value)', exported.jsonKeys >= 8 && exported.jsonFirst.$type && exported.jsonFirst.$value, JSON.stringify(exported.jsonFirst));

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'توكنز';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«توكنز» في البحث بيلاقي اللوحة', search.some((l) => /توكنز/.test(l)), search.join(' | '));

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
