// Resizing WITH content scaling (req. 49/274): round trips must return the artwork to the exact pixel,
// across three different aspect ratios, in both directions. Measured by comparing geometry, not by the
// test merely not throwing.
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
  store.newDocument({ name: 'مقاسات', width: 1080, height: 1080, background: 'white' });
  const ids = [];
  for (let i = 0; i < 3; i += 1) {
    const l = store.addLayer('shape', { name: `شكل ${i + 1}`, shape: 'rect' });
    store.updateLayer(l.id, { x: 40 + i * 120, y: 60 + i * 140, w: 648, h: 270, fill: '#4FD1C5' }, { label: 's', coalesce: false });
    ids.push(l.id);
  }
  const bg = store.addLayer('shape', { name: 'خلفية' });
  store.updateLayer(bg.id, { x: 0, y: 0, w: 1080, h: 1080, fill: '#101820' }, { label: 'bg', coalesce: false });
  return { ids, bg: bg.id };
});

const geometry = () => page.evaluate(({ ids, bg }) => {
  const { store } = window.__pixexls;
  const pick = (id) => { const l = store.doc.layers.find((x) => x.id === id); return [l.x, l.y, l.w, l.h]; };
  return { boxes: ids.map(pick), bg: pick(bg), canvas: [store.doc.width, store.doc.height] };
}, setup);

const original = await geometry();

const trip = async (w, h) => {
  const res = await page.evaluate(async ({ w, h }) => {
    const { store, shell } = window.__pixexls;
    store.resizeScaleContent = true;
    const r = store.resizeCanvas(w, h, { scaleContent: true });
    await new Promise((r2) => setTimeout(r2, 120));
    const pick = (id) => { const l = store.doc.layers.find((x) => x.id === id); return [l.x, l.y, l.w, l.h]; };
    return { ok: r.ok, boxes: [pick(window.__pixexls.store.doc.layers[1].id)], canvas: [store.doc.width, store.doc.height] };
  }, { w, h });
  await wait(80);
  return res;
};

const sizes = [[600, 1600], [9000, 1200], [1080, 1080]];
const seen = [];
for (const [w, h] of sizes) {
  await trip(w, h);
  const g = await geometry();
  seen.push({ size: `${w}×${h}`, boxes: g.boxes, right: Math.max(...g.boxes.map((b) => b[0] + b[2])), canvas: g.canvas });
}
const back = await geometry();
const same = (a, b) => a.length === b.length && a.every((r, i) => r.every((v, k) => v === b[i][k]));
check('الرجوع لمقاس الأصل بيرجّع الأشكال بالبكسل', same(back.boxes, original.boxes), JSON.stringify({ back: back.boxes, was: original.boxes }));
check('والخلفية رجعت زي ما كانت', same([back.bg], [original.bg]), JSON.stringify({ back: back.bg, was: original.bg }));
check('الكانفس رجع 1080×1080', back.canvas[0] === 1080 && back.canvas[1] === 1080, JSON.stringify(back.canvas));
check('مفيش خروج بره الكادر في الرحلات', seen.every((s) => s.right <= Number(s.size.split('×')[0]) + 1), JSON.stringify(seen.map((s) => [s.size, Math.round(s.right)])));
const ratios = seen.map((s) => s.boxes.map((b) => Math.round((b[2] / b[3]) * 100) / 100));
check('نفس نسبة العرض/الطول في كل رحلة (تحجيم متساوي)', ratios.every((r) => r.every((v) => Math.abs(v - 648 / 270) < 0.02)), JSON.stringify(ratios));

const toggle = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  await shell.ui.openSheet('doc');
  await new Promise((r) => setTimeout(r, 400));
  const btn = document.querySelector('#doc-scale-toggle');
  const before = { text: btn?.textContent?.trim(), note: document.querySelector('#doc-scale-note')?.textContent?.trim() };
  btn?.click();
  await new Promise((r) => setTimeout(r, 150));
  const after = { text: document.querySelector('#doc-scale-toggle')?.textContent?.trim(), note: document.querySelector('#doc-scale-note')?.textContent?.trim() };
  return { before, after, state: store.resizeScaleContent };
});
check('زرار التحجيم بيقول حالته', toggle.before.text !== toggle.after.text && /مفعّل|مقفول|on|off/.test(toggle.after.text || ''), JSON.stringify(toggle));
check('والشرح تحته بيتغيّر معاه', toggle.before.note !== toggle.after.note && (toggle.after.note || '').length > 10, JSON.stringify([toggle.before.note?.slice(0, 40), toggle.after.note?.slice(0, 40)]));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await page.screenshot({ path: '/tmp/e2e257-scale.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
