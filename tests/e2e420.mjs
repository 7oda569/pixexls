// The Levels histogram must say why it is empty. Measured on the live site: with a fresh document the
// box looked blank, because the label was 16px on a canvas scaled down to 338px wide.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(async () => {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    if (window.caches) { const k = await caches.keys(); await Promise.all(k.map((x) => caches.delete(x))); }
  } catch { /* nothing cached */ }
});
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2600));

const empty = await p.evaluate(async () => {
  await window.__pixexls.ui.openSheet('adjust');
  await new Promise((r) => setTimeout(r, 1000));
  const cv = document.getElementById('hist-canvas');
  const note = document.getElementById('hist-note');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  // Count pixels that are clearly ink (bright, and not the 4% white wash of the background).
  let strong = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 120 && d[i + 1] > 120 && d[i + 2] > 120 && d[i + 3] > 200) strong += 1;
  return { strong, note: note ? note.textContent : null, box: `${cv.width}x${cv.height}` };
});
check('the panel opened with a histogram box', !!empty.box, empty.box);
check('the empty state draws readable text, not a faint label', empty.strong > 1500, `${empty.strong} ink pixels`);
check('and the reason is repeated in text under the box', /مفيش بكسلات|No pixels/.test(empty.note || ''), (empty.note || 'no note').slice(0, 70));

const filled = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 400; c.height = 300;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 400, 300);
  g.addColorStop(0, '#0b1e3a'); g.addColorStop(1, '#f59e0b');
  x.fillStyle = g; x.fillRect(0, 0, 400, 300);
  s.addImageLayer(c.toDataURL('image/png'), 400, 300, 'Gradient');
  s.commit('f', { coalesce: false });
  await new Promise((r) => setTimeout(r, 400));
  await window.__pixexls.ui.openSheet('adjust');
  await new Promise((r) => setTimeout(r, 900));
  const note = document.getElementById('hist-note');
  const cv = document.getElementById('hist-canvas');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let bars = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] > 150 && d[i + 1] > 100) bars += 1;
  return { note: note ? note.textContent : null, bars };
});
check('with pixels the histogram draws its bars', filled.bars > 1200, `${filled.bars} lit pixels`);
check('and the readout replaces the empty message', !/مفيش بكسلات|No pixels/.test(filled.note || ''), (filled.note || '').slice(0, 60));
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/levels-empty-state.png' });
await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
