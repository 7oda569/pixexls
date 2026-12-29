// The rulers track the work: a marker follows the pointer at the exact document pixel, and every
// guide shows up as a tick on its ruler — so a guide stays findable even when it is off screen.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile206-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

const setup = await page.evaluate(() => {
  const { store, view } = window.__pixexls;
  store.doc.guides = [];
  store.setRulers(true);
  view.fit();
  const stage = document.getElementById('stage').getBoundingClientRect();
  const wrap = document.getElementById('canvas-wrap').getBoundingClientRect();
  return { zoom: store.view.zoom, offset: { x: wrap.left - stage.left, y: wrap.top - stage.top }, wrap: { left: wrap.left, top: wrap.top } };
});

// the marker sits at the pointer's document x: compare the painted column in the top ruler
const markerAt = async (docX, docY) => {
  const client = { x: setup.wrap.left + docX * setup.zoom, y: setup.wrap.top + docY * setup.zoom };
  await page.mouse.move(client.x, client.y);
  await wait(150);
  return page.evaluate(() => {
    const h = document.getElementById('ruler-h');
    const ctx = h.getContext('2d');
    const dpr = h.width / h.clientWidth;
    // The marker is the only thing painted at the very top row (ticks sit at the bottom edge), so
    // the brightest column up there is the marker.
    const row = ctx.getImageData(0, 1, h.width, 1).data;
    let best = -1, bestV = 0;
    for (let x = 0; x < h.width; x += 1) {
      const i = x * 4;
      const v = row[i] + row[i + 1] + row[i + 2];
      if (v > bestV) { bestV = v; best = x; }
    }
    return { column: best / dpr, brightest: bestV };
  });
};

const m1 = await markerAt(240, 300);
check('مؤشر المسطرة بيتحرك مع الماوس (عند ٢٤٠)', Math.abs(m1.column - (setup.offset.x + 240 * setup.zoom)) <= 3,
  `عمود ${Math.round(m1.column)} مقابل ${Math.round(setup.offset.x + 240 * setup.zoom)}`);

const m2 = await markerAt(620, 300);
check('وبيتحرك لمكانه الجديد (عند ٦٢٠)', Math.abs(m2.column - (setup.offset.x + 620 * setup.zoom)) <= 3,
  `عمود ${Math.round(m2.column)} مقابل ${Math.round(setup.offset.x + 620 * setup.zoom)}`);
check('المؤشر فعلاً مرسوم (عمود ساطع)', m2.brightest > 400, String(m2.brightest));

// a guide leaves a tick on its ruler
const tick = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const h = document.getElementById('ruler-h');
  const ctx = h.getContext('2d');
  const countPink = () => {
    const d = ctx.getImageData(0, Math.max(0, h.height - 7), h.width, 7).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 120 && d[i + 2] > 60 && d[i] > d[i + 1] + 30) n += 1;
    }
    return n;
  };
  const before = countPink();
  store.addGuide('x', 380);
  store.addGuide('x', 640);
  await new Promise((r) => setTimeout(r, 300));
  const after = countPink();
  return { before, after, guides: store.doc.guides.length };
});
check('كل دليل بيبان كعلامة على المسطرة', tick.guides === 2 && tick.after > tick.before + 20,
  `${tick.before} → ${tick.after} بكسل وردي`);

// leaving the stage clears the marker
const cleared = await page.evaluate(async () => {
  const { view } = window.__pixexls;
  const before = !!view.pointerDoc;
  document.getElementById('stage').dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 150));
  return { before, after: !!view.pointerDoc };
});
check('المؤشر بيختفي لما الماوس يخرج من اللوحة', cleared.before === true && cleared.after === false, JSON.stringify(cleared));

// hiding the rulers keeps the pointer tracking cheap and paints nothing
const hidden = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.setRulers(false);
  await new Promise((r) => setTimeout(r, 200));
  return { hidden: document.getElementById('ruler-h').classList.contains('hidden') };
});
check('لما المساطر مخفية مفيش مؤشر', hidden.hidden === true, String(hidden.hidden));

await page.evaluate(() => { window.__pixexls.store.setRulers(true); });
await wait(300);
await page.screenshot({ path: '/downloads/ruler-marker-206.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
