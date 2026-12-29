// Lighting analysis (req. 3): the analysis panel must read real pixels and report light numbers that
// move the right way — dark stays dark, a black/white split reads harsh, a warm palette reads warm.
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

const makeDoc = (kind) => page.evaluate(async (kind) => {
  const { store } = window.__pixexls;
  store.newDocument({ name: kind, width: 600, height: 600, background: kind === 'dark' ? '#141420' : '#ffffff' });
  const palette = { dark: ['#141420', '#1d1d2b'], split: ['#000000', '#ffffff'], warm: ['#e67828', '#f2a34a'], flat: ['#808080', '#8a8a8a'], white: ['#ffffff', '#ffffff'] }[kind];
  const half = store.addLayer('shape', { name: 'نص1', shape: 'rect' });
  store.updateLayer(half.id, { x: 0, y: 0, w: 300, h: 600, fill: palette[0] }, { label: 'a', coalesce: false });
  const other = store.addLayer('shape', { name: 'نص2', shape: 'rect' });
  store.updateLayer(other.id, { x: 300, y: 0, w: 300, h: 600, fill: palette[1] }, { label: 'b', coalesce: false });
  return { id: store.doc.id };
}, kind);

const analyse = async () => page.evaluate(async () => {
  const { shell } = window.__pixexls;
  await shell.ui.openSheet('analysis');
  await new Promise((r) => setTimeout(r, 400));
  document.querySelector('#an-run')?.click();
  for (let i = 0; i < 60 && document.querySelector('#an-light-group')?.hidden !== false; i += 1) await new Promise((r) => setTimeout(r, 100));
  const m = await import(new URL('js/engines/design-analysis.js', document.baseURI).href);
  const { store } = window.__pixexls;
  const canvas = document.querySelector('#view');
  const ctx = canvas.getContext('2d');
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return {
    light: m.lightingAnalysis(data),
    text: document.querySelector('#an-light')?.textContent?.trim() || '',
    visible: document.querySelector('#an-light-group')?.hidden === false
  };
});

await makeDoc('dark');
const dark = await analyse();
check('قسم الإضاءة بيظهر بعد التحليل', dark.visible && dark.text.length > 20, dark.text.slice(0, 60));
check('تصميم غامق بيتقرا غامق', dark.light && dark.light.verdict === 'dark' && dark.light.mean < 60, JSON.stringify(dark.light));

await makeDoc('split');
const split = await analyse();
check('نص أسود ونص أبيض بيتقرا مدى واسع', split.light && split.light.range > 200 && split.light.deviation > 90 && split.light.shadow > 20 && split.light.highlight > 20, JSON.stringify(split.light));

await makeDoc('warm');
const warm = await analyse();
check('ألوان دافية بتتقرا دافية', warm.light && warm.light.warm > 60 && warm.light.saturation > 20 && warm.light.neutral < 20, JSON.stringify(warm.light));

await makeDoc('flat');
const flat = await analyse();
check('رمادي مسطّح بيتقرا مسطّح', flat.light && flat.light.deviation < 12 && flat.light.verdict === 'flat' && flat.light.saturation < 10, JSON.stringify(flat.light));

// The reviewer's exact case: a #808080 field with no shadow and no highlight at all.
const gray = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.newDocument({ name: 'gray', width: 500, height: 500, background: '#808080' });
  const l = store.addLayer('shape', { name: 'مربع', shape: 'rect' });
  store.updateLayer(l.id, { x: 100, y: 100, w: 200, h: 200, fill: '#8a8a8a' }, { label: 'g', coalesce: false });
  await new Promise((r) => setTimeout(r, 600));
  const m = await import(new URL('js/engines/design-analysis.js', document.baseURI).href);
  const canvas = document.querySelector('#view');
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  return m.lightingAnalysis(data);
});
check('رمادي كله وسط = مسطّح مش متوازن', gray.verdict === 'flat' && gray.mid > 90, JSON.stringify(gray));

check('الأرقام مكتوبة في اللوحة مش مخفية', /متوسط الإضاءة|Mean luminance/.test(flat.text) && /الانحراف|deviation/.test(flat.text), flat.text.slice(0, 80));
await makeDoc('white');
const white = await analyse();
check('أبيض صافي بيتقرا محايد مش دافي', white.light && white.light.neutral > 95 && white.light.warm === 0 && white.light.verdict === 'bright', JSON.stringify(white.light));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.screenshot({ path: '/tmp/e2e260-light.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
