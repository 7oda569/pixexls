// req. 3 — colour and lighting analysis, measured on a design whose answer is known in advance.
// The test builds a document with a fixed pixel recipe (half deep shadow, half bright highlight, then a
// warm field and a cool field), reads the numbers the engine returns, and then reads the panel the
// person actually sees. A number that only exists in the engine is not a feature.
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

// A design with a known answer: left half #141414 (shadow), right half #f2f2f2 (highlight).
const built = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 600; c.height = 600;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141414'; ctx.fillRect(0, 0, 300, 600);
  ctx.fillStyle = '#f2f2f2'; ctx.fillRect(300, 0, 300, 600);
  s.addImageLayer(c.toDataURL('image/png'), 600, 600, 'نص وظل');
  await new Promise((r) => setTimeout(r, 500));
  return { layers: s.doc.layers.length };
});
check('the test design is in the document', built.layers >= 2, `${built.layers} layers`);

// The engine's own numbers, from the pixels.
const engine = await p.evaluate(async () => {
  const { analyseImage } = await import('./js/engines/colour-analysis.js');
  const { flatten } = await import('./js/engines/export-engine.js');
  const s = window.__pixexls.store;
  const canvas = flatten(s.doc);
  const a = analyseImage(canvas);
  return a && a.ok ? { lighting: a.lighting, temperature: a.temperature, verdict: a.temperatureVerdict, palette: a.palette.map((x) => ({ hex: x.hex, share: x.share })), harmony: a.harmony, contrast: a.contrast } : { error: a && a.reason };
});
check('the analysis ran on the design pixels', !engine.error, JSON.stringify(engine.lighting));
check('half shadow and half highlight, as drawn', Math.abs(engine.lighting.shadows - 50) <= 3 && Math.abs(engine.lighting.highlights - 50) <= 3, `shadow ${engine.lighting.shadows}% · mid ${engine.lighting.midtones}% · light ${engine.lighting.highlights}%`);
check('the palette shares add up to about 100%', Math.abs(engine.palette.reduce((a, c) => a + c.share, 0) - 100) <= 4, `${engine.palette.reduce((a, c) => a + c.share, 0)}%`);
check('the two drawn colours are the palette', engine.palette.slice(0, 2).every((c) => ['#141414', '#f2f2f2'].includes(c.hex)), engine.palette.slice(0, 3).map((c) => c.hex).join(','));

// Warm and cool, measured the same way.
const temps = await p.evaluate(async () => {
  const { analyseImage } = await import('./js/engines/colour-analysis.js');
  const make = (hex) => {
    const c = document.createElement('canvas'); c.width = 120; c.height = 120;
    const x = c.getContext('2d'); x.fillStyle = hex; x.fillRect(0, 0, 120, 120);
    return c;
  };
  const warm = analyseImage(make('#ff7700'));
  const cool = analyseImage(make('#0077ff'));
  return { warm: warm.temperatureVerdict, cool: cool.temperatureVerdict, warmN: warm.temperature, coolN: cool.temperature };
});
check('a warm field reads warm', temps.warm === 'warm', `${temps.warmN}`);
check('a cool field reads cool', temps.cool === 'cool', `${temps.coolN}`);

// The panel, opened from the menu, showing those numbers.
await p.evaluate(() => window.__pixexls.shell.ui.openSheet('colourAnalysis'));
await new Promise((r) => setTimeout(r, 1200));
const panel = await p.evaluate(() => {
  const body = document.querySelector('#sheet-body');
  const text = (body && body.textContent) || '';
  return {
    title: (document.querySelector('#sheet-title') || {}).textContent || '',
    hasSwatches: document.querySelectorAll('#ca-palette > *').length,
    hasLight: (document.querySelector('#ca-light') || {}).textContent || '',
    text: text.replace(/\s+/g, ' ').slice(0, 400)
  };
});
check('the panel opened with its title', /ألوان|Colour/i.test(panel.title), panel.title);
check('the palette is drawn as swatches, not just words', panel.hasSwatches >= 2, `${panel.hasSwatches} swatches`);
check('the lighting numbers are on the screen', /50/.test(panel.hasLight) || /٥٠/.test(panel.hasLight), panel.hasLight.replace(/\s+/g, ' ').slice(0, 120));

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
