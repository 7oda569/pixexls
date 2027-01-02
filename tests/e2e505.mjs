// Margin fitting (Mahmoud's decision): the app measures the generated picture and adds the margin the
// person asked for, because the provider ignores it. Measured independently here, on the shown pixels.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2200));
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  await window.__pixexls.ui.openSheet('artDirector'); await w(800);
  document.querySelector('#ad-subject').value = 'footballer in a red kit, stadium floodlights behind';
  document.querySelector('#ad-mood').value = 'sports';
  document.querySelector('#ad-margin').value = '20';
  document.querySelector('#ad-build').click(); await w(600);
  document.querySelector('#ad-generate').click();
});
let ready = false;
for (let i = 0; i < 24; i += 1) {
  await new Promise((r) => setTimeout(r, 2500));
  ready = await p.evaluate(() => !!document.querySelector('#ad-preview img'));
  if (ready) break;
}
const out = await p.evaluate(async () => {
  const note = (document.querySelector('#ad-note')?.textContent || '').trim();
  const img = document.querySelector('#ad-preview img');
  if (!img) return { note, ok: false };
  await new Promise((r) => { if (img.complete) r(); else img.onload = r; });
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  const { data, width, height } = x.getImageData(0, 0, c.width, c.height);
  // Background from the border ring, subject as everything far from it — written here, not imported,
  // so the check does not trust the code it is checking.
  const ring = [];
  const at = (px, py) => { const i = (py * width + px) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  for (let px = 0; px < width; px += 2) { ring.push(at(px, 1), at(px, height - 2)); }
  for (let py = 0; py < height; py += 2) { ring.push(at(1, py), at(width - 2, py)); }
  const med = (k) => ring.map((r2) => r2[k]).sort((a, b2) => a - b2)[Math.floor(ring.length / 2)];
  const bg = [med(0), med(1), med(2)];
  let x0 = width; let y0 = height; let x1 = -1; let y1 = -1;
  for (let py = 0; py < height; py += 1) {
    for (let px = 0; px < width; px += 1) {
      const [r, g, bb] = at(px, py);
      if (Math.hypot(r - bg[0], g - bg[1], bb - bg[2]) <= 34) continue;
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
  }
  const pct = (v, of) => Math.round((v / of) * 100);
  return {
    ok: x1 > 0, note, size: `${width}×${height}`,
    margins: { left: pct(x0, width), right: pct(width - x1 - 1, width), top: pct(y0, height), bottom: pct(height - y1 - 1, height) }
  };
});
const near = (v) => Math.abs(v - 20) <= 6;
check('١ · الصورة اتولدت واتعرضت', out.ok === true, out.size || out.note.slice(0, 70));
check('٢ · اللوحة قالت إنها هي اللي ظبطت الكادر', /الكادر اتظبط هنا/.test(out.note), out.note.slice(0, 110));
check('٣ · الهامش المقاس على اليسار ٢٠٪ (±٦)', out.ok && near(out.margins.left), `${out.margins?.left}%`);
check('٤ · واليمين', out.ok && near(out.margins.right), `${out.margins?.right}%`);
check('٥ · وفوق', out.ok && near(out.margins.top), `${out.margins?.top}%`);
check('٦ · وتحت', out.ok && near(out.margins.bottom), `${out.margins?.bottom}%`);
check('٧ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.evaluate(() => document.querySelector('#ad-preview')?.scrollIntoView({ block: 'center' }));
await new Promise((r) => setTimeout(r, 600));
await p.screenshot({ path: '/downloads/margin-0149-85.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
