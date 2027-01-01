// The governing rule: a parameter earns its place in precision mode only if changing it changes the
// picture. One shared baseline, then one image per parameter with a single token swapped and nothing
// else — plus a repeat of the baseline, because the free Worker takes no seed and two identical
// prompts are not two identical pictures. Anything whose difference does not beat that noise floor is
// dropped, with the number that dropped it.
//
// Cost: 1 baseline + 1 repeat + one image per parameter. Images are the scarce thing here.
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';

const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const GAP_MS = Number(process.env.GAP_MS || 1800);

// The one thing each parameter changes in the base prompt. Old → new, nothing else touched.
const VARIANTS = [
  { id: 'lighting.kelvin', find: '5600K', put: '2700K', label: '5600K → 2700K' },
  { id: 'lighting.angle', find: '135°', put: '45°', label: '135° → 45°' },
  { id: 'lighting.quality', find: 'hard 8°', put: 'soft 60°', label: 'hard 8° → soft 60°' },
  { id: 'lighting.contrast', find: '3:1', put: '1:1', label: '3:1 → 1:1' },
  { id: 'camera.lens', find: '200mm', put: '35mm', label: '200mm → 35mm' },
  { id: 'camera.aperture', find: 'f/2.8', put: 'f/11', label: 'f/2.8 → f/11' },
  { id: 'camera.shutter', find: '1/2000s', put: '1/60s', label: '1/2000s → 1/60s' },
  { id: 'composition.headline', find: 'top 33%', put: 'top 0%', label: '33% → 0%' },
  { id: 'composition.margin', find: '8% margin', put: '20% margin', label: '8% → 20%' },
  { id: 'composition.negative', find: '20% negative space', put: '60% negative space', label: '20% → 60%' },
  { id: 'colors.hex', find: '#0B1B33, #F4F6FA', put: '#C81D25, #F2E8CF', label: 'navy/white → red/cream' },
  { id: 'background.blur', find: '8px', put: '0px', label: '8px → 0px' },
  { id: 'background.luminance', find: '50% luminance', put: '18% luminance', label: '50% → 18%' },
  { id: 'subject.scale', find: '65% of frame height', put: '35% of frame height', label: '65% → 35%' }
];

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));

const plan = (ONLY ? VARIANTS.filter((v) => ONLY.includes(v.id)) : VARIANTS);
const OUT = process.env.OUT || '/tmp/precision-results.json';
const state = { startedAt: new Date().toISOString(), noise: null, basePromptChars: 0, baseBytes: 0, rows: [], spent: 0 };
const save = () => writeFileSync(OUT, JSON.stringify(state, null, 2));
// One picture per call, so a timeout costs at most the picture in flight and everything before it is
// already on disk. The baseline is generated once and reused; the repeat measures the provider's own
// noise, because the free Worker takes no seed.
const prep = await p.evaluate(async () => {
  const { buildImagePrompt } = await import(new URL('js/engines/prompt-builder.js', location.href).href);
  const built = buildImagePrompt({
    idea: 'بوستر مباراة كورة في استاد بالليل',
    presetId: 'sports-matchday',
    aspect: '1:1',
    emptySpace: 'top',
    provider: 'worker-flux'
  });
  window.__pp = { prompt: built.ok ? built.prompt : '', base: null, repeat: null };
  return { ok: built.ok, reason: built.reason || '', chars: built.prompt ? built.prompt.length : 0, prompt: built.prompt || '' };
});
if (!prep.ok) { console.log(JSON.stringify({ error: prep.reason })); process.exit(1); }
state.basePromptChars = prep.chars;
save();

const shoot = async (prompt) => p.evaluate(async (text) => {
  const { generateImage } = await import(new URL('js/engines/ai-engine.js', location.href).href);
  const r = await generateImage(text, { width: 1024, height: 1024 });
  if (!r.ok) return { ok: false, reason: r.reason };
  return { ok: true, dataUrl: r.dataUrl, bytes: r.bytes, provider: r.provider, ms: r.ms || null };
}, prompt);

const diff = async (a, bb) => p.evaluate(async (u1, u2) => {
  const load = (u) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = u; });
  const px = async (u) => { const i = await load(u); if (!i) return null; const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 256, 256); return x.getImageData(0, 0, 256, 256).data; };
  const A = await px(u1); const B = await px(u2);
  if (!A || !B) return null;
  let sum = 0; let moved = 0; let n = 0;
  for (let i = 0; i < A.length; i += 4) { const d = (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3; sum += d; if (d > 8) moved += 1; n += 1; }
  return { meanDiff: Number((sum / n).toFixed(2)), pctMoved: Number(((moved / n) * 100).toFixed(1)) };
}, a, bb);

const base = await shoot(prep.prompt);
state.spent += 1;
if (!base.ok) { state.rows.push({ id: 'baseline', failed: base.reason }); save(); await b.close(); process.exit(1); }
state.baseBytes = base.bytes;
save();

const repeat = await shoot(prep.prompt);
state.spent += 1;
if (repeat.ok) state.noise = await diff(base.dataUrl, repeat.dataUrl);
save();

for (const v of plan) {
  if (!prep.prompt.includes(v.find)) { state.rows.push({ id: v.id, label: v.label, skipped: `token «${v.find}» not in the base prompt` }); save(); continue; }
  const img = await shoot(prep.prompt.replace(v.find, v.put));
  state.spent += 1;
  if (!img.ok) { state.rows.push({ id: v.id, label: v.label, failed: img.reason }); save(); continue; }
  const d = await diff(base.dataUrl, img.dataUrl);
  state.rows.push({ id: v.id, label: v.label, bytes: img.bytes, ms: img.ms, ...(d || {}) });
  save();
}

await b.close();
writeFileSync(process.env.OUT || '/tmp/precision-results.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(state, null, 1).slice(0, 4000));
