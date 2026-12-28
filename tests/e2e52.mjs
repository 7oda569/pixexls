import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6f E2E: easing curves on the frame tween.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile52-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const shape = store.addLayer('shape');
  store.updateLayer(shape.id, { x: 100, y: 100, w: 160, h: 160, fill: '#22d3ee' }, { label: 'shape-fill', coalesce: false });
  const run = (easing) => {
    // fresh pair of frames for each easing so the results are comparable
    store.updateLayer(shape.id, { x: 100 }, { label: 'layer-props', coalesce: false });
    store.doc.frames = [];
    store.addFrame();
    store.addFrame();
    store.updateLayer(shape.id, { x: 700 }, { label: 'layer-props', coalesce: false });
    store.saveCurrentFrame();
    const r = store.tweenFrames(0, 1, 4, easing);
    const xs = store.frames().map((f) => {
      const l = (f.snap.layers || []).find((x) => x.id === shape.id);
      return l ? Math.round(l.x) : null;
    });
    return { added: r.added, xs };
  };
  return { linear: run('linear'), easeIn: run('ease-in'), easeOut: run('ease-out') };
});

check('الاستيفاء الخطي بيدّي مواضع متساوية المسافات',
  JSON.stringify(out.linear.xs) === JSON.stringify([100, 220, 340, 460, 580, 700]), out.linear.xs.join(','));
check('«تسارع» بيبدأ بطيء (أول إطار بيني أقرب للبداية)',
  out.easeIn.xs[1] < out.linear.xs[1], `easeIn=${out.easeIn.xs[1]} vs linear=${out.linear.xs[1]}`);
check('«تباطؤ» بيبدأ سريع (أول إطار بيني أبعد من الخطي)',
  out.easeOut.xs[1] > out.linear.xs[1], `easeOut=${out.easeOut.xs[1]} vs linear=${out.linear.xs[1]}`);
check('كل المنحنيات بتوصل لنفس النهاية', out.easeIn.xs[5] === 700 && out.easeOut.xs[5] === 700, `${out.easeIn.xs[5]}, ${out.easeOut.xs[5]}`);

// the UI exposes the easing select and uses it
await page.click('[data-btab="timeline"]');
await wait(600);
const ui = await page.evaluate(() => ({
  select: !!document.querySelector('#tl-ease'),
  options: [...document.querySelectorAll('#tl-ease option')].map((o) => o.value)
}));
check('قائمة منحنيات التوقيت موجودة في اللوحة', ui.select && ui.options.length === 4, ui.options.join(','));
await page.evaluate(() => {
  const sel = document.querySelector('#tl-ease');
  sel.value = 'ease-out';
  document.querySelector('#tl-tween').click();
});
await wait(700);
const frames = await page.evaluate(() => document.querySelectorAll('.tl-frame').length);
check('الانتقال من الواجهة شغال مع المنحنى المختار', frames >= 4, `${frames} frames`);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/570-easing.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
