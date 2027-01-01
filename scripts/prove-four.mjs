// The four that only just got a working measurement: does the provider actually move them?
// One baseline, then one picture per parameter with a single token swapped — five images, no more.
// With no repeat of the baseline there is no noise floor this round, so the result is "the attribute
// moved this far", said as a distance, never as "proven".
import puppeteer from 'puppeteer-core';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
const OUT = process.env.OUT || '/tmp/prove-four.json';
const MAX_IMAGES = Number(process.env.MAX_IMAGES || 5);

const VARIANTS = [
  { id: 'lighting.quality', find: 'hard key light', put: 'soft key light', label: 'hard key light → soft key light', attr: 'soft' },
  { id: 'composition.headline', find: 'top 33%', put: 'top 0%', label: 'top 33% → top 0%', attr: 'headline' },
  { id: 'composition.margin', find: '8% margin', put: '20% margin', label: 'margin 8% → 20%', attr: 'margin' },
  { id: 'composition.negative', find: '20% negative space', put: '60% negative space', label: 'negative 20% → 60%', attr: 'negative' }
];

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));

const prep = await p.evaluate(async () => {
  const { buildImagePrompt } = await import(new URL('js/engines/prompt-builder.js', location.href).href);
  const built = buildImagePrompt({ idea: 'بوستر مباراة كورة في استاد بالليل', presetId: 'sports-matchday', aspect: '1:1', emptySpace: 'top', provider: 'worker-flux' });
  return { ok: built.ok, prompt: built.prompt || '' };
});
if (!prep.ok) { console.log(JSON.stringify({ error: 'no prompt' })); await b.close(); process.exit(1); }

const state = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { startedAt: new Date().toISOString(), base: null, rows: [], spent: 0, quotaError: null };
const save = () => writeFileSync(OUT, JSON.stringify(state, null, 2));

const shoot = async (prompt) => {
  const r = await p.evaluate(async (text) => {
    const { generateImage } = await import(new URL('js/engines/ai-engine.js', location.href).href);
    const g = await generateImage(text, { width: 1024, height: 1024 });
    return g.ok ? { ok: true, dataUrl: g.dataUrl, bytes: g.bytes, ms: g.ms || null } : { ok: false, reason: g.reason };
  }, prompt);
  if (!r.ok) return r;
  const m = await p.evaluate(async (url) => {
    const frame = await import(new URL('js/engines/frame-measure.js', location.href).href);
    const ref = await import(new URL('js/engines/reference-measure.js', location.href).href);
    const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
    if (!img) return null;
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const raw = x.getImageData(0, 0, c.width, c.height);
    const light = ref.lightDirection(raw);
    return {
      soft: light.soft ? 1 : 0,
      edgeRatio: Number(light.edgeRatio || 0),
      headline: frame.headlineBand(raw).value,
      margin: frame.tightMargin(raw).value,
      negative: frame.negativeShare(raw).value
    };
  }, r.dataUrl);
  return { ...r, m };
};

if (!state.base) {
  const base = await shoot(prep.prompt);
  if (!base.ok) { state.quotaError = base.reason; save(); console.log(JSON.stringify({ stopped: 'base failed', reason: base.reason })); await b.close(); process.exit(2); }
  state.base = base; state.spent += 1; save();
}

const done = new Set(state.rows.map((r) => r.id));
for (const v of VARIANTS) {
  if (state.spent >= MAX_IMAGES) break;
  if (done.has(v.id)) continue;
  if (!prep.prompt.includes(v.find)) { state.rows.push({ id: v.id, skipped: `token «${v.find}» not in the base prompt` }); save(); continue; }
  const img = await shoot(prep.prompt.replace(v.find, v.put));
  if (!img.ok) { state.quotaError = img.reason; state.rows.push({ id: v.id, failed: img.reason }); save(); console.log(JSON.stringify({ stopped: 'quota or error', id: v.id, reason: img.reason })); await b.close(); process.exit(2); }
  state.spent += 1;
  const a = state.base.m; const bb = img.m;
  state.rows.push({
    id: v.id, label: v.label, attr: v.attr,
    from: a[v.attr], to: bb[v.attr],
    delta: Math.round(Math.abs((bb[v.attr] || 0) - (a[v.attr] || 0)) * 10) / 10,
    bytes: img.bytes, ms: img.ms
  });
  save();
}

await b.close();
console.log(JSON.stringify({ spent: state.spent, base: state.base && state.base.m, rows: state.rows }, null, 1));
