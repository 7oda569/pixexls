// The AI panel, against the real free gateway: every result must land in the document.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(700);

// A real little design: background, two shapes, a headline in white.
await page.evaluate(() => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(1080, 1080);
  store.doc.background = 'color';
  store.doc.backgroundColor = '#1B1F2A';
  const a = store.addLayer('shape', { name: 'دائرة', shape: 'circle' });
  store.updateLayer(a.id, { x: 120, y: 140, w: 420, h: 420, fill: '#E2603A' }, { label: 'a', coalesce: false });
  const b = store.addLayer('shape', { name: 'مربع', shape: 'rect' });
  store.updateLayer(b.id, { x: 560, y: 300, w: 360, h: 300, fill: '#4FD1C5' }, { label: 'b', coalesce: false });
  const t = store.addLayer('text', { name: 'عنوان' });
  store.updateLayer(t.id, { x: 90, y: 760, w: 900, h: 160, text: 'قهوة مختصة', fontSize: 96, fill: '#FFFFFF' }, { label: 't', coalesce: false });
  window.__pixexls.shell.ui.openSheet('aiKilo');
});
await wait(1200);
const opened = await page.evaluate(() => ({ sheet: !!document.querySelector('#ak-analyse'), warning: document.querySelector('.group .small-note[style*="e0b072"]')?.textContent?.slice(0, 60) || '' }));
check('لوحة الـAI فتحت وفيها تحذير الخصوصية', opened.sheet && opened.warning.length > 20, opened.warning);

// 1) Analyse: notes must cite numbers measured from the canvas.
const analyse = await page.evaluate(async () => {
  const ai = await import(new URL('js/engines/ai-design.js', document.baseURI).href);
  const t0 = performance.now();
  const r = await ai.analyseDesignWithAi(window.__pixexls.store);
  return { notes: r.notes, model: r.model, ms: r.ms, cached: r.cached, facts: r.facts, wall: Math.round(performance.now() - t0) };
});
const numbered = analyse.notes.filter((n) => /\d/.test(n));
check('«حلّل تصميمي» رجّع ملاحظات بأرقام من الكانفس', analyse.notes.length >= 2 && numbered.length >= 2, `${analyse.notes.length} ملاحظة · ${numbered.length} فيها أرقام`);
check('الرد جه من Kilo (اسم موديل + زمن)', !!analyse.model && analyse.ms > 0, `${analyse.model} · ${analyse.ms}ms${analyse.cached ? ' · cached' : ''}`);
check('الأرقام مقاسة هنا مش من الموديل', !!analyse.facts?.contrasts?.length || !!analyse.facts?.margins_px, JSON.stringify(analyse.facts?.margins_px));

// 2) Palette: three palettes, and applying one changes the document.
const palette = await page.evaluate(async () => {
  const ai = await import(new URL('js/engines/ai-design.js', document.baseURI).href);
  const { store } = window.__pixexls;
  const r = await ai.suggestPalettes(store);
  const before = { bg: store.doc.backgroundColor, fill: store.doc.layers.find((l) => l.type === 'shape')?.fill };
  const res = ai.applyPalette(store, r.palettes[0]);
  await new Promise((x) => setTimeout(x, 300));
  return { count: r.palettes.length, first: r.palettes[0], res, before, after: { bg: store.doc.backgroundColor, fill: store.doc.layers.find((l) => l.type === 'shape')?.fill }, model: r.model, ms: r.ms };
});
check('٣ باليتات بألوان hex صالحة وتباين محسوب', palette.count === 3 && palette.first.colors.every((c) => /^#[0-9A-F]{6}$/.test(c)), `${palette.count} · ${palette.first.colors.join(' ')} · تباين ${palette.first.ratio}`);
check('الباليتة نزلت على التصميم فعلًا', palette.res.ok && palette.after.bg === palette.first.colors[0] && palette.first.colors.includes(palette.after.fill), `${palette.before.bg}/${palette.before.fill} → ${palette.after.bg}/${palette.after.fill} (من ${palette.first.colors.join(' ')})`);

// 3) Copy → real text layers.
const copy = await page.evaluate(async () => {
  const ai = await import(new URL('js/engines/ai-design.js', document.baseURI).href);
  const { store } = window.__pixexls;
  const r = await ai.writeCopy(store, 'افتتاح فرع جديد لقهوة مختصة');
  const before = store.doc.layers.filter((l) => l.type === 'text').length;
  const res = ai.applyCopy(store, r);
  await new Promise((x) => setTimeout(x, 300));
  return { headline: r.headline, subhead: r.subhead, res, before, after: store.doc.layers.filter((l) => l.type === 'text').length, model: r.model, ms: r.ms };
});
check('«اكتب نص» رجّع عنوان عربي وحطّه كطبقات فعلية', !!copy.headline && copy.after > copy.before, `«${copy.headline}» · نصوص ${copy.before} → ${copy.after}`);

// 4) Brief → a new project with the brief's size and colours.
const brief = await page.evaluate(async () => {
  const ai = await import(new URL('js/engines/ai-design.js', document.baseURI).href);
  const { store } = window.__pixexls;
  const r = await ai.readBrief('بوست مربع ١٠٨٠×١٠٨٠ لقهوة مختصة، ألوان دافية بني وبرتقالي، عنوان قصير عن التحميص الطازج');
  const res = await ai.applyBrief(store, r.spec);
  await new Promise((x) => setTimeout(x, 400));
  return { spec: r.spec, res, doc: { w: store.doc.width, h: store.doc.height, bg: store.doc.backgroundColor, layers: store.doc.layers.length }, model: r.model, ms: r.ms };
});
check('«اقرأ بريف» عمل مشروع جديد بالمقاس واللون', brief.res.ok && brief.doc.w === brief.spec.w && brief.doc.h === brief.spec.h, `${brief.doc.w}×${brief.doc.h} · ${brief.doc.bg} · ${brief.doc.colors ?? brief.spec.colors.length} ألوان`);

await page.evaluate(() => window.__pixexls.shell.ui.openSheet('aiKilo'));
await wait(500);
await page.screenshot({ path: '/tmp/e2e236-ai.png' });
if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
