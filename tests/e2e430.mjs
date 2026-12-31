// req. 110 — colour management: a picture that carries a non-sRGB profile has to be convertible, and
// the conversion has to be real colour science, not a label. The test builds a profile whose answer is
// known (gamma 1.8, sRGB primaries: mid grey 128 must land near 146 in sRGB), runs it through the
// engine, then through the panel's own buttons on a layer, and reads the pixels before and after.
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

// A grey layer plus a gamma-1.8 profile with sRGB primaries — the classic "camera space" case.
const seeded = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 200; c.height = 200;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 200, 200);
  const layer = s.addImageLayer(c.toDataURL('image/png'), 200, 200, 'رمادي');
  const table = (gamma) => { const t = new Array(256); for (let i = 0; i < 256; i += 1) t[i] = Math.pow(i / 255, gamma); return t; };
  const sRGB_D50 = [
    [0.4360747, 0.3850649, 0.1430804],
    [0.2225045, 0.7168786, 0.0606169],
    [0.0139322, 0.0971045, 0.7141733]
  ];
  layer.icc = {
    description: 'Camera RGB (gamma 1.8)', colorSpace: 'RGB', supported: true, isLut: false, reason: '',
    matrix: sRGB_D50, curves: { r: table(1.8), g: table(1.8), b: table(1.8) }
  };
  s.commit('icc-test');
  await new Promise((r) => setTimeout(r, 400));
  return { hasLayer: !!layer, icc: !!layer.icc };
});
check('a layer carrying a non-sRGB profile exists', seeded.hasLayer && seeded.icc);

// The engine's own arithmetic: 128 under gamma 1.8 must come out near 146 in sRGB.
const math = await p.evaluate(async () => {
  const { profileFromStorable, iccToSrgb, isSrgbLike } = await import('./js/engines/icc.js');
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => l.name === 'رمادي') || s.doc.layers.find((l) => l.icc);
  const prof = profileFromStorable(layer.icc);
  const t = iccToSrgb(prof);
  const grey = t ? t(128, 128, 128) : null;
  const srgbProf = profileFromStorable({ ...layer.icc, description: 'sRGB IEC61966-2.1' });
  return { grey, supported: !!t, srgbLike: isSrgbLike(srgbProf), notSrgbLike: isSrgbLike(prof) };
});
check('the profile is convertible', math.supported === true);
check('mid grey moves the way gamma 1.8 says it should', math.grey && Math.abs(math.grey[0] - 146) <= 6, math.grey ? `128 → ${Math.round(math.grey[0])}` : 'no transform');
check('a profile that calls itself sRGB is recognised as sRGB', math.srgbLike === true && math.notSrgbLike === false, `srgb:${math.srgbLike} camera:${math.notSrgbLike}`);

// The panel: open it, measure, then convert, and read the layer's pixels.
await p.evaluate(() => window.__pixexls.shell.ui.openSheet('colorManage'));
await new Promise((r) => setTimeout(r, 1000));
const panel = await p.evaluate(() => ({
  opened: !!document.querySelector('#sheet-body'),
  hasCheck: !!document.querySelector('#cm-check'),
  hasConvert: !!document.querySelector('#cm-convert'),
  text: (document.querySelector('#sheet-body') || {}).textContent?.replace(/\s+/g, ' ').slice(0, 220) || ''
}));
check('the colour panel opened with its two buttons', panel.hasCheck && panel.hasConvert, panel.text);
check('the panel names the profile it found', /Camera RGB|gamma 1\.8/.test(panel.text), panel.text.slice(0, 120));

await p.click('#cm-check');
await new Promise((r) => setTimeout(r, 900));
const measured = await p.evaluate(() => (document.querySelector('#cm-state') || {}).textContent || '');
check('the panel measures the shift before converting', /\d/.test(measured), measured.replace(/\s+/g, ' ').slice(0, 140));

const before = await p.evaluate(async () => {
  const s = window.__pixexls.store; const l = s.doc.layers.find((x) => x.name === 'رمادي') || s.doc.layers.find((x) => x.icc);
  const img = new Image();
  return new Promise((res) => {
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = 8; c.height = 8;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, 8, 8);
      res([...ctx.getImageData(4, 4, 1, 1).data].slice(0, 3));
    };
    img.src = l.ops[l.ops.length - 1].src;
  });
});
await p.click('#cm-convert');
await new Promise((r) => setTimeout(r, 2500));
const after = await p.evaluate(async () => {
  const s = window.__pixexls.store; const l = s.doc.layers.find((x) => x.name === 'رمادي') || s.doc.layers.find((x) => x.icc);
  const img = new Image();
  return new Promise((res) => {
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = 8; c.height = 8;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, 8, 8);
      res([...ctx.getImageData(4, 4, 1, 1).data].slice(0, 3));
    };
    img.src = l.ops[l.ops.length - 1].src;
  });
});
const shift = Math.abs(after[0] - before[0]);
check('converting changes the pixels of the layer', shift >= 8, `${before.join(',')} → ${after.join(',')} (Δ${shift})`);
check('the converted grey matches the expected sRGB value', Math.abs(after[0] - 146) <= 8, `${after[0]} (expected ~146)`);

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
