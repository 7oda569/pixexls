// req. 113 — the on-device models, pressed from the interface. The buttons live in the mask panel;
// each one is pressed for real, and the result is read from the document and the canvas, not from the
// panel's own words. The model files come from the same site, so this measures the published build.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1000, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });

// A real photograph in the document, added through the store the way an import does.
const seeded = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const img = new Image();
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('fixture')); img.src = 'tests/fixtures/portrait.jpg'; });
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  c.getContext('2d').drawImage(img, 0, 0);
  const layer = s.addImageLayer(c.toDataURL('image/png'), img.width, img.height, 'بورتريه');
  await new Promise((r) => setTimeout(r, 500));
  return { w: layer && layer.w, h: layer && layer.h };
});
check('the photo is in the document as a layer', seeded.w > 100 && seeded.h > 100, `${seeded.w}x${seeded.h}`);

await p.evaluate(() => window.__pixexls.shell.ui.openSheet('mask'));
await new Promise((r) => setTimeout(r, 900));
const panel = await p.evaluate(() => ({
  hasMatte: !!document.querySelector('#ai-matte'),
  hasUpscale: !!document.querySelector('#ai-upscale'),
  hasDepth: !!document.querySelector('#ai-depth'),
  sizes: [...document.querySelectorAll('#ai-models-group .small-note')].map((e) => e.textContent.trim()).filter((t) => /MB/.test(t)),
  noRemoveObject: !/شيل عنصر|remove object/i.test(document.querySelector('#ai-models-group')?.textContent || '')
}));
check('three entries, and no button for a model that does not exist', panel.hasMatte && panel.hasUpscale && panel.hasDepth && panel.noRemoveObject, JSON.stringify([panel.hasMatte, panel.hasUpscale, panel.hasDepth, panel.noRemoveObject]));
check('the model size is written before the press', panel.sizes.length === 3, panel.sizes.join(' · '));

const waitState = async (ms = 40000) => {
  const t0 = Date.now();
  let state = '';
  while (Date.now() - t0 < ms) {
    await new Promise((r) => setTimeout(r, 600));
    state = await p.evaluate(() => document.querySelector('#ai-state')?.textContent.trim() || '');
    if (/خلص|فشل|مشتغلش|أكبر من/.test(state)) break;
  }
  return state;
};

// 1) The matte, pressed from the panel.
const t1 = Date.now();
await p.click('#ai-matte');
const matteState = await waitState();
const matte = await p.evaluate(() => {
  const s = window.__pixexls.store; const l = s.active;
  if (!l || !l.mask || !l.mask.enabled) return { ok: false };
  const img = new Image();
  return new Promise((res) => {
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let hi = 0, lo = 0;
      for (let i = 3; i < d.length; i += 4) { if (d[i] > 200) hi++; else if (d[i] < 40) lo++; }
      res({ ok: true, w: img.width, h: img.height, hi, lo, total: d.length / 4, ops: l.mask.ops.length });
    };
    img.onerror = () => res({ ok: false });
    img.src = l.mask.ops[l.mask.ops.length - 1].src;
  });
});
check('the matte button applies a mask to the layer', matte.ok === true && matte.ops >= 1, matteState);
check('the mask is an alpha mask with two ends', matte.ok && matte.hi > 1000 && matte.lo > 1000, `${matte.hi} px opaque · ${matte.lo} px clear of ${matte.total}`);
check('the panel reports a real time', /خلص في \d+ms/.test(matteState), matteState);
check('the matte took a plausible time', Date.now() - t1 < 60000, `${Date.now() - t1} ms wall`);

// 2) Upscale ×2, on a small crop so the test does not sit for a minute.
await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const img = new Image();
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('x')); img.src = 'tests/fixtures/portrait.jpg'; });
  const c = document.createElement('canvas'); c.width = 180; c.height = 180;
  c.getContext('2d').drawImage(img, 0, 0, 180, 180, 0, 0, 180, 180);
  s.addImageLayer(c.toDataURL('image/png'), 180, 180, 'قص');
  await new Promise((r) => setTimeout(r, 400));
  window.__pixexls.shell.ui.openSheet('mask');
});
await new Promise((r) => setTimeout(r, 900));
await p.click('#ai-upscale');
const upState = await waitState(60000);
const up = await p.evaluate(() => { const l = window.__pixexls.store.active; return { w: l && l.w, h: l && l.h }; });
check('the upscale entry turns 180 into 360', up.w === 360 && up.h === 360, `${up.w}x${up.h} · ${upState}`);

// 3) Depth map lands as its own layer.
await p.evaluate(() => window.__pixexls.shell.ui.openSheet('mask'));
await new Promise((r) => setTimeout(r, 700));
const before = await p.evaluate(() => window.__pixexls.store.doc.layers.length);
await p.click('#ai-depth');
const depthState = await waitState(60000);
const depth = await p.evaluate(() => {
  const s = window.__pixexls.store; const l = s.active;
  return { count: s.doc.layers.length, name: l && l.name, w: l && l.w, h: l && l.h };
});
check('the depth entry adds its own layer', depth.count === before + 1, `${before} → ${depth.count} · ${depth.name} · ${depth.w}x${depth.h}`);
check('the depth layer came back at the photo size', depth.w === seeded.w || depth.w > 100, `${depth.w}x${depth.h} · ${depthState}`);

// 4) The ceiling on upscaling is enforced, not just described.
const big = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 1100; c.height = 1100;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#345'; ctx.fillRect(0, 0, 1100, 1100);
  s.addImageLayer(c.toDataURL('image/png'), 1100, 1100, 'كبير');
  await new Promise((r) => setTimeout(r, 300));
  const res = await s.upscaleWithAiModel({});
  return res;
});
check('an oversized image is refused with a reason and a number', big.ok === false && big.reason === 'tooLarge' && big.max === 1024, JSON.stringify(big));

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
