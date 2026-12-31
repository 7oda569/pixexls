// The grain slider in the timeline bar is a promise: "animated grain". It was wired to a document
// property that nothing ever painted, so the slider moved a number and the picture did not change.
// This test reads the pixels: grain off must be perfectly flat, grain on must add real variance, the
// same moment must repeat exactly, and a different moment must not.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1100, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });

const out = await p.evaluate(async () => {
  const { renderDocument } = await import('./js/engines/render-engine.js');
  const s = window.__pixexls.store;
  // A flat mid-grey document: any grain is visible against it, and nothing else can explain a change.
  const c = document.createElement('canvas'); c.width = 240; c.height = 240;
  c.getContext('2d').fillStyle = '#808080'; c.getContext('2d').fillRect(0, 0, 240, 240);
  s.addImageLayer(c.toDataURL('image/png'), 240, 240, 'رمادي');
  await new Promise((r) => setTimeout(r, 400));
  s.doc.width = 240; s.doc.height = 240;
  s.doc.background = 'color'; s.doc.backgroundColor = '#808080';
  s.doc.fxGrain = 0;

  const shot = (timeMs) => {
    const canvas = document.createElement('canvas'); canvas.width = 240; canvas.height = 240;
    const ctx = canvas.getContext('2d');
    renderDocument(s.doc, ctx, { timeMs });
    const d = ctx.getImageData(0, 0, 240, 240).data;
    let min = 255, max = 0, sum = 0, n = 0;
    const sample = [];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 8) continue;
      min = Math.min(min, d[i]); max = Math.max(max, d[i]); sum += d[i]; n += 1;
      if (sample.length < 400) sample.push(d[i]);
    }
    return { min, max, mean: Math.round(sum / Math.max(1, n)), n, sample };
  };

  const flat = shot(0);
  s.doc.fxGrain = 60;
  const grained = shot(0);
  const grainedAgain = shot(0);
  const later = shot(500);
  let diffPixels = 0;
  for (let i = 0; i < grained.sample.length; i += 1) if (grained.sample[i] !== flat.sample[i]) diffPixels += 1;
  let repeatSame = 0; let changedLater = 0;
  for (let i = 0; i < grained.sample.length; i += 1) {
    if (grained.sample[i] !== grainedAgain.sample[i]) repeatSame += 1;
    if (grained.sample[i] !== later.sample[i]) changedLater += 1;
  }
  // The slider in the timeline bar has to move the same number the renderer reads. The bar only
  // exists while the timeline is the open bottom tab, so the test opens it the way a person would.
  const shell = window.__pixexls.shell;
  if (typeof shell.setBottomTab === 'function') shell.setBottomTab('timeline');
  await new Promise((r) => setTimeout(r, 700));
  const slider = document.querySelector('#tl-grain');
  let sliderOk = null;
  if (slider) {
    slider.value = '35';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    sliderOk = Number(s.doc.fxGrain);
  }
  s.doc.fxGrain = 0;
  return { flat, grained, diffPixels, repeatSame, changedLater, sliderOk, sampled: grained.sample.length };
});

check('grain off paints a perfectly flat picture', out.flat.min === out.flat.max, `${out.flat.min}..${out.flat.max}`);
check('grain on changes the pixels', out.diffPixels > out.sampled * 0.5, `${out.diffPixels} of ${out.sampled} sampled pixels changed`);
check('grain on produces a real spread, not a uniform shift', out.grained.max - out.grained.min >= 20, `${out.grained.min}..${out.grained.max}`);
check('the mean stays near the grey it was painted on', Math.abs(out.grained.mean - out.flat.mean) <= 6, `${out.flat.mean} → ${out.grained.mean}`);
check('the same moment repeats exactly', out.repeatSame === 0, `${out.repeatSame} pixels differed`);
check('a later moment is a different grain', out.changedLater > out.sampled * 0.5, `${out.changedLater} of ${out.sampled} changed`);
check('the timeline slider drives the same value the renderer reads', out.sliderOk === 35, `slider set 35 → doc.fxGrain ${out.sliderOk}`);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
