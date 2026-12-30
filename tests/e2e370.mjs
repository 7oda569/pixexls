// Item 58 — colour correction. The test measures the DOCUMENT pixels (flattened design), not the
// panel: a warm, low-contrast image must come out with its cast reduced and its range restored, the
// panel must show the measured numbers, undo must bring the original back, and every button must be
// reachable by elementFromPoint without scrolling.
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

const built = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas');
  c.width = 480; c.height = 480;
  const x = c.getContext('2d');
  for (let y = 0; y < 480; y++) for (let xx = 0; xx < 480; xx++) {
    const r = 120 + Math.round(50 * xx / 480), g = 110 + Math.round(40 * xx / 480), b = 90 + Math.round(30 * xx / 480);
    x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(xx, y, 1, 1);
  }
  s.doc.width = 480; s.doc.height = 480; s.doc.background = '#ffffff';
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.addImageLayer(c.toDataURL('image/png'), 480, 480, 'warm test');
  return s.doc.layers.length;
});
check('an image layer is in the document', built === 1, `layers ${built}`);

const docStats = () => page.evaluate(async () => {
  const { flatten } = await import(new URL('js/engines/export-engine.js', location.href).href);
  const s = window.__pixexls.store;
  const canvas = flatten(s.doc, { scale: 0.5, opaque: true });
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data;
  let sr = 0, sg = 0, sb = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++; }
  const m = [sr / n, sg / n, sb / n];
  const grey = (m[0] + m[1] + m[2]) / 3;
  return { mean: m.map(v => Math.round(v * 10) / 10), spread: (Math.max(...m) - Math.min(...m)) / grey, layers: s.doc.layers.length };
});

const before = await docStats();
check('the document starts warm (cast > 20%)', before.spread > 0.2, `cast ${(before.spread * 100).toFixed(1)}% mean ${before.mean.join('/')}`);

await page.evaluate(() => window.__pixexls.ui.openSheet('colourCorrect'));
await new Promise(r => setTimeout(r, 900));
const panel = await page.evaluate(() => {
  const st = document.querySelector('#cc-status');
  const nums = document.querySelector('#cc-numbers');
  return { status: st ? st.textContent.trim() : '', numbers: nums ? nums.textContent.trim() : '', hasApply: !!document.querySelector('#cc-apply'), hasRun: !!document.querySelector('#cc-run') };
});
check('the panel measured the design and says so', panel.status.length > 10 && /بكسلات|pixels/.test(panel.status), panel.status.slice(0, 80));
check('the panel lists the measured numbers', /الصبغة|cast/.test(panel.numbers) && /%/.test(panel.numbers) && /125/.test(panel.numbers), panel.numbers.slice(0, 110));

const reach = await page.evaluate(() => {
  const out = [];
  for (const id of ['cc-run', 'cc-apply']) {
    const el = document.getElementById(id);
    if (!el) { out.push([id, 'missing']); continue; }
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    out.push([id, hit && (hit.id === id || el.contains(hit)) ? 'ok' : (hit ? (hit.id || hit.className || hit.tagName) : 'null')]);
  }
  return out;
});
check('every panel button answers elementFromPoint without scrolling', reach.every(([, v]) => v === 'ok'), JSON.stringify(reach));

await page.click('#cc-apply');
await new Promise(r => setTimeout(r, 1500));
const after = await docStats();
check('the correction lands as one new layer', after.layers === before.layers + 1, `${before.layers} -> ${after.layers}`);
check('the cast drops by more than half', after.spread < before.spread * 0.5, `${(before.spread * 100).toFixed(1)}% -> ${(after.spread * 100).toFixed(1)}%`);
check('the channels come out near neutral', after.spread < 0.06, `mean ${before.mean.join('/')} -> ${after.mean.join('/')}`);
const said = await page.evaluate(() => document.querySelector('#cc-status')?.textContent.trim() || '');
check('the panel reports the measured result, not a claim', /الصبغة|cast/.test(said) && /\d/.test(said), said.slice(0, 90));

await page.evaluate(() => window.__pixexls.store.undo());
await new Promise(r => setTimeout(r, 800));
const undone = await docStats();
check('undo restores the original pixels in one step', undone.layers === before.layers && Math.abs(undone.spread - before.spread) < 0.02, `${undone.layers} layers · cast ${(undone.spread * 100).toFixed(1)}%`);
check('no page errors', errs.length === 0, errs.join(' | '));

const pass = results.filter(r => r.p).length;
console.log(`\n${pass}/${results.length}`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
