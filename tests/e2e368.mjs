// Item 88 — layout intelligence: thirteen measured dimensions, weights that follow the design type,
// a score out of 100 and the top three priorities. The test reads numbers, and checks that a messy
// layout scores lower than a clean one and that switching the type changes the weights.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2500));

const build = (kind) => page.evaluate((k) => {
  const s = window.__pixexls.store;
  s.doc.width = 1080; s.doc.height = 1080; s.doc.background = '#ffffff';
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const mk = (x, y, w, h, fill) => {
    const r = s.addLayer('shape');
    const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
    Object.assign(l, { x, y, w, h, fill, shape: 'rect', rev: (l.rev || 0) + 1 });
  };
  const txt = (x, y, w, size, fill, text) => {
    const r = s.addLayer('text');
    const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
    Object.assign(l, { x, y, w, h: size * 1.5, size, fill, color: fill, text, rev: (l.rev || 0) + 1 });
  };
  if (k === 'good') {
    mk(80, 80, 920, 420, '#0f172a');
    txt(80, 540, 920, 64, '#111111', 'الأهلي والزمالك');
    txt(80, 680, 920, 28, '#333333', 'استاد القاهرة · ٣٠ ديسمبر');
    mk(80, 820, 920, 180, '#e11d48');
  } else {
    mk(7, 3, 300, 90, '#8a8a8a');
    txt(431, 141, 200, 24, '#8f8f8f', 'الأهلي');
    mk(613, 397, 120, 60, '#9a9a9a');
    txt(37, 719, 160, 24, '#8d8d8d', 'الزمالك');
    mk(940, 950, 90, 40, '#777777');
  }
  s.commit('setup');
  window.__pixexls.ui.openSheet('analysis');
  return s.doc.layers.length;
}, kind);

const analyse = async () => {
  await page.evaluate(() => { const b = document.querySelector('#an-run'); if (b) b.click(); });
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 500));
    const ready = await page.evaluate(() => !!document.querySelector('#an-score')?.innerText.trim());
    if (ready) break;
  }
  return page.evaluate(() => ({
    score: Number((document.querySelector('#an-score')?.innerText.match(/\d+/) || [0])[0]),
    scoreText: document.querySelector('#an-score')?.innerText.replace(/\s+/g, ' ').trim() || '',
    dims: [...document.querySelectorAll('#an-dims > div')].length,
    weights: [...document.querySelectorAll('#an-dims > div')].map((d) => Number((d.innerText.match(/وزن\s*(\d+)/) || [])[1] || 0)),
    priorities: [...document.querySelectorAll('#an-priorities > div')].length,
    prioritiesText: document.querySelector('#an-priorities')?.innerText.replace(/\s+/g, ' ').trim() || '',
    types: [...document.querySelectorAll('#an-type [data-type]')].map((b) => b.dataset.type)
  }));
};

await build('good');
const good = await analyse();
console.log('good:', JSON.stringify({ score: good.score, dims: good.dims, weights: good.weights, priorities: good.priorities }));
check('thirteen dimensions are measured', good.dims === 13, String(good.dims));
check('the weights add up to about 100%', Math.abs(good.weights.reduce((a, b) => a + b, 0) - 100) <= 3, JSON.stringify(good.weights));
check('a score out of 100 is shown', good.score > 0 && /\/100/.test(good.scoreText), good.scoreText);
check('three priorities are named', good.priorities >= 3, good.prioritiesText.slice(0, 120));

await build('bad');
const bad = await analyse();
console.log('bad:', JSON.stringify({ score: bad.score, dims: bad.dims }));
check('a messy layout scores lower than a clean one', bad.score < good.score, `${bad.score} vs ${good.score}`);

// switching the design type must change the weights, not just the label
const weightsBefore = bad.weights;
const switched = await page.evaluate(async () => {
  const btn = document.querySelector('#an-type [data-type="print"]');
  if (!btn) return { pressed: false };
  // The analysis report is long; bring the chip row into view the way a user would, then press it.
  btn.scrollIntoView({ block: 'center' });
  await new Promise((r3) => setTimeout(r3, 200));
  const r = btn.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (!hit || (hit.dataset.type !== 'print' && !btn.contains(hit))) return { pressed: false, blocked: hit ? hit.className : 'none' };
  hit.click();
  await new Promise((r2) => setTimeout(r2, 500));
  return {
    pressed: true,
    weights: [...document.querySelectorAll('#an-dims > div')].map((d) => Number((d.innerText.match(/وزن\s*(\d+)/) || [])[1] || 0)),
    score: Number((document.querySelector('#an-score')?.innerText.match(/\d+/) || [0])[0])
  };
});
check('the type chip is pressable by its own hit-test', switched.pressed === true, JSON.stringify(switched).slice(0, 120));
check('switching the type changes the weights', switched.pressed && JSON.stringify(switched.weights) !== JSON.stringify(weightsBefore), `${JSON.stringify(weightsBefore)} → ${JSON.stringify(switched.weights)}`);

check('no page errors', errs.length === 0, errs.join(' | '));
const passed = results.filter(r => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
