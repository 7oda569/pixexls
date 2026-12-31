// A video export that says "ok" while the frames lost their pictures is the worst kind of success.
// frame-coverage.js was written for exactly that and was imported by nothing, so the check never ran.
// This test proves the measurement itself on known pixel arrays, then runs a real two-frame export and
// reads the coverage numbers it now reports.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 900, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });

// 1) The measurement itself, on arrays whose answer is known.
const unit = await p.evaluate(async () => {
  const { coverageOf, judgeFrames } = await import('./js/engines/frame-coverage.js');
  const px = (fn, n = 1000) => {
    const d = new Uint8ClampedArray(n * 4);
    for (let i = 0; i < n; i += 1) { const [r, g, bl, a] = fn(i); d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = bl; d[i * 4 + 3] = a; }
    return d;
  };
  const empty = coverageOf(px(() => [0, 0, 0, 255]));
  const half = coverageOf(px((i) => (i < 500 ? [255, 255, 255, 255] : [0, 0, 0, 255])));
  const full = coverageOf(px(() => [200, 30, 30, 255]));
  const lost = judgeFrames([0.2, 0.01, 0.02], 0.2);
  const fine = judgeFrames([0.2, 0.19, 0.21], 0.2);
  const emptyDoc = judgeFrames([0, 0], 0);
  return { empty, half, full, lost, fine, emptyDoc };
});
check('coverage of a black frame is zero', unit.empty === 0, String(unit.empty));
check('coverage of half a frame is about half', Math.abs(unit.half - 0.5) < 0.02, unit.half.toFixed(3));
check('coverage of a full frame is one', unit.full === 1, String(unit.full));
check('frames that lost their picture are called lost', unit.lost.lost >= 2 && unit.lost.emptyRender === true, JSON.stringify(unit.lost).slice(0, 120));
check('frames that kept their picture are not', unit.fine.lost === 0 && unit.fine.emptyRender === false, `lost ${unit.fine.lost}`);
check('an intentionally empty document is not a failure', unit.emptyDoc.emptyRender === false, JSON.stringify(unit.emptyDoc).slice(0, 100));

// 2) A real export, with the numbers it now reports.
const exported = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 240; c.height = 240;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#2b6cb0'; ctx.fillRect(0, 0, 240, 240);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(40, 40, 120, 120);
  s.addImageLayer(c.toDataURL('image/png'), 240, 240, 'إطار');
  await new Promise((r) => setTimeout(r, 400));
  // A second frame, the way the timeline makes one: a snapshot of the current document.
  if (s.frames().length < 2) s.addFrame();
  await new Promise((r) => setTimeout(r, 500));
  if (s.frames().length < 2) s.duplicateFrame(0);
  await new Promise((r) => setTimeout(r, 500));
  const { exportFramesVideo, videoSupported } = await import('./js/engines/video-engine.js');
  if (!videoSupported()) return { supported: false };
  const res = await exportFramesVideo(s, { fps: 4, scale: 0.5 });
  return { supported: true, ok: res.ok, reason: res.reason, coverage: res.coverage, bytes: res.bytes, frames: s.frames().length };
});
if (!exported.supported) {
  check('video export is unavailable in this browser, so the numbers are not claimed', true, 'MediaRecorder missing');
} else {
  check('the export reports coverage, not just bytes', !!exported.coverage && exported.coverage.frames > 0, JSON.stringify(exported.coverage));
  check('the reference coverage comes from the document itself', exported.coverage && exported.coverage.reference > 0, `reference ${exported.coverage && exported.coverage.reference}`);
  check('a healthy export is not called lost', exported.ok === true && (exported.coverage ? exported.coverage.lost === 0 : false), `${exported.reason || 'ok'} · ${exported.bytes} bytes`);
}

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
