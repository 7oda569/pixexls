// Brush heads (req. 101): each head must paint something, paint something different, and survive a
// replay from the saved op list (that is what a reopened project does).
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

const heads = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const l = store.addLayer('raster', { name: 'brush-test' });
  store.setActiveLayer?.(l.id);
  store.selectedLayerIds = [l.id];
  store.setTool('brush');
  return ['round', 'flat', 'bristle', 'spray', 'charcoal'];
});
await wait(400);

const picker = await page.evaluate(() => {
  const sel = document.querySelector('#opt-brush-head');
  return { there: !!sel, options: sel ? [...sel.options].map((o) => o.value) : [] };
});
check('اختيار رأس الفرشاة موجود في الشريط', picker.there && picker.options.length === 6, JSON.stringify(picker.options));

const box = await page.evaluate(() => {
  const c = document.querySelector('#view');
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});

const stats = {};
for (let i = 0; i < heads.length; i += 1) {
  await page.evaluate((h) => {
    const sel = document.querySelector('#opt-brush-head');
    sel.value = h;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    window.__pixexls.store.toolSettings.brush.size = 44;
    window.__pixexls.store.toolSettings.brush.color = '#ffffff';
    window.__pixexls.store.toolSettings.brush.opacity = 1;
    window.__pixexls.store.toolSettings.brush.hardness = 0.85;
  }, heads[i]);
  const y = box.y + box.h * (0.18 + i * 0.16);
  await page.mouse.move(box.x + box.w * 0.3, y);
  await page.mouse.down();
  for (let k = 1; k <= 12; k += 1) await page.mouse.move(box.x + box.w * 0.3 + k * 22, y + Math.sin(k / 2) * 10);
  await page.mouse.up();
  await wait(120);
  stats[heads[i]] = await page.evaluate((prev) => {
    const { store } = window.__pixexls;
    const l = store.doc.layers.find((x) => x.name === 'brush-test');
    const ctx = l.canvas.getContext('2d');
    const d = ctx.getImageData(0, 0, l.canvas.width, l.canvas.height).data;
    let painted = 0; let sum = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 8) { painted += 1; sum += d[i + 3]; }
    return { painted, delta: painted - prev, mean: painted ? Math.round(sum / painted) : 0, ops: l.ops.length, head: l.ops[l.ops.length - 1]?.head };
  }, i === 0 ? 0 : Object.values(stats)[i - 1].painted);
}

const deltas = Object.values(stats).map((s) => s.delta);
check('كل رأس فرشاة رسم حاجة', deltas.every((c) => c > 50), JSON.stringify(Object.fromEntries(Object.entries(stats).map(([h, s]) => [h, s.delta]))));
check('الرؤوس مختلفة عن بعضها', new Set(deltas).size === deltas.length, JSON.stringify(deltas));
check('الرأس بيتسجّل مع الخطوة', Object.entries(stats).every(([h, s]) => s.head === h), JSON.stringify(Object.fromEntries(Object.entries(stats).map(([h, s]) => [h, s.head]))));

const replay = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const l = store.doc.layers.find((x) => x.name === 'brush-test');
  const before = l.canvas.getContext('2d').getImageData(0, 0, l.canvas.width, l.canvas.height).data;
  let a = 0; for (let i = 3; i < before.length; i += 4) if (before[i] > 8) a += 1;
  const m = await import(new URL('js/engines/paint-engine.js', document.baseURI).href);
  m.replayOps(l);
  const after = l.canvas.getContext('2d').getImageData(0, 0, l.canvas.width, l.canvas.height).data;
  let b = 0; for (let i = 3; i < after.length; i += 4) if (after[i] > 8) b += 1;
  return { before: a, after: b };
});
check('إعادة الرسم من الخطوات المحفوظة بترسم نفس الحاجة', replay.after > 0 && Math.abs(replay.after - replay.before) / Math.max(1, replay.before) < 0.25, JSON.stringify(replay));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.evaluate(() => { const ui = window.__pixexls.shell.ui; ui.closeSheet?.(); });
await wait(300);
await page.screenshot({ path: '/tmp/e2e247-brush-heads.png' });
const barShot = await page.evaluate(() => {
  const bar = document.querySelector('#options-bar');
  const r = bar.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, head: !!bar.querySelector('#opt-brush-head') };
});
await page.screenshot({ path: '/tmp/e2e247-options-bar.png', clip: { x: Math.max(0, barShot.x), y: Math.max(0, barShot.y), width: Math.min(1278, barShot.w), height: Math.max(40, barShot.h) } });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
