// Asset search (reqs 242 and 243): every raster layer in the document is indexed by what can be
// measured — its colours and their shares, how light it is, its shape, and its name. A query is read
// as those properties (colour words, light/dark, square/wide/tall, type words, or a name fragment),
// and "visually similar" is a real distance over the colour histogram and the shape, not a guess.
import { analyseImage } from './colour-analysis.js';
import { flatten } from './export-engine.js';

const COLOUR_WORDS = [
  { ar: ['أحمر', 'حمراء', 'احمر'], en: ['red'], hue: 0, tol: 20 },
  { ar: ['برتقالي', 'برتقالى'], en: ['orange'], hue: 30, tol: 18 },
  { ar: ['أصفر', 'اصفر', 'ذهبي', 'دهبي'], en: ['yellow', 'gold'], hue: 50, tol: 18 },
  { ar: ['أخضر', 'اخضر'], en: ['green'], hue: 120, tol: 45 },
  { ar: ['تركواز', 'فيروزي'], en: ['teal', 'cyan', 'turquoise'], hue: 180, tol: 25 },
  { ar: ['أزرق', 'ازرق', 'سماوي'], en: ['blue'], hue: 220, tol: 35 },
  { ar: ['بنفسجي', 'موف'], en: ['purple', 'violet'], hue: 275, tol: 30 },
  { ar: ['وردي', 'زهري', 'بينك'], en: ['pink', 'magenta'], hue: 330, tol: 25 },
  { ar: ['بني'], en: ['brown'], hue: 25, tol: 15, maxLight: 0.5 },
  { ar: ['رمادي'], en: ['grey', 'gray'], sat: 0.12 },
  { ar: ['أبيض', 'ابيض'], en: ['white'], minLight: 0.85 },
  { ar: ['أسود', 'اسود'], en: ['black'], maxLight: 0.15 }
];

function hueOf(r, g, b) {
  const rr = r / 255, gg = g / 255, bb = b / 255;
  const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb);
  const d = max - min;
  if (d === 0) return null;
  let h;
  if (max === rr) h = ((gg - bb) / d + (gg < bb ? 6 : 0)) * 60;
  else if (max === gg) h = ((bb - rr) / d + 2) * 60;
  else h = ((rr - gg) / d + 4) * 60;
  return h;
}

function hexRgb(hex) {
  const c = String(hex).replace('#', '');
  return { r: parseInt(c.slice(0, 2), 16), g: parseInt(c.slice(2, 4), 16), b: parseInt(c.slice(4, 6), 16) };
}

// One entry per artwork raster layer, with the numbers a search can use.
export function indexAssets(doc) {
  const out = [];
  const area = (doc?.width || 0) * (doc?.height || 0);
  const layers = (doc?.layers || []).filter((l) => l.visible !== false && l.type === 'raster');
  const bottom = layers[0];
  for (const l of layers) {
    if (l === bottom && area && (l.w * l.h) / area >= 0.9) continue;
    let colours = [];
    let light = 0.5;
    try {
      const canvas = flatten({ ...doc, layers: [{ ...l, x: 0, y: 0 }], background: 'transparent', backgroundColor: 'transparent' }, { opaque: false, scale: Math.min(1, 200 / Math.max(1, l.w)) });
      const a = analyseImage(canvas, { paletteSize: 4 });
      if (a.ok) {
        colours = a.palette.map((p) => {
          const { r, g, b } = hexRgb(p.hex);
          return { hex: p.hex, share: p.share, hue: hueOf(r, g, b), light: (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 };
        });
        light = colours.reduce((n, c) => n + c.light * c.share, 0) / (colours.reduce((n, c) => n + c.share, 0) || 1);
      }
    } catch { /* an unreadable layer simply has no colours */ }
    out.push({
      id: l.id,
      name: l.name || '',
      type: l.type,
      w: Math.round(l.w),
      h: Math.round(l.h),
      aspect: l.h ? Math.round((l.w / l.h) * 100) / 100 : 1,
      light: Math.round(light * 100) / 100,
      colours
    });
  }
  return out;
}

const normalise = (q) => String(q || '').trim().toLowerCase().replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

function colourMatches(word, asset) {
  const spec = COLOUR_WORDS.find((c) => [...c.ar, ...c.en].some((w) => normalise(w) === word));
  if (!spec) return null;
  for (const c of asset.colours) {
    // Light bounds apply to every colour word that has them (brown is dark AND warm; white is light).
    if (spec.minLight !== undefined && c.light < spec.minLight) continue;
    if (spec.maxLight !== undefined && c.light > spec.maxLight) continue;
    if (spec.sat !== undefined) {
      if (c.hue === null) return c;
      continue;
    }
    if (spec.hue === undefined || c.hue === null) continue;
    // Circular hue distance: |((h - target + 540) mod 360) - 180| is the short way round.
    const d = Math.abs(((c.hue - spec.hue + 540) % 360) - 180);
    if (d <= (spec.tol || 20)) return c;
  }
  return null;
}

// The query, read as properties. Every hit carries the reason so the person sees why it matched.
export function searchAssets(query, index) {
  const words = normalise(query).split(/[\s،,]+/).filter(Boolean);
  if (!words.length) return index.map((a) => ({ ...a, score: 0, why: [] }));
  return index.map((a) => {
    let score = 0;
    const why = [];
    for (const w of words) {
      const colour = colourMatches(w, a);
      if (colour) { score += 40; why.push(`${w} → ${colour.hex}`); continue; }
      if (['غامق', 'داكن', 'dark'].includes(w) && a.light < 0.4) { score += 25; why.push(`${w} (سطوع ${a.light})`); continue; }
      if (['فاتح', 'light'].includes(w) && a.light > 0.6) { score += 25; why.push(`${w} (سطوع ${a.light})`); continue; }
      if (['مربع', 'square'].includes(w) && a.aspect > 0.9 && a.aspect < 1.1) { score += 20; why.push(`${w} (${a.aspect})`); continue; }
      if (['عريض', 'wide'].includes(w) && a.aspect >= 1.3) { score += 20; why.push(`${w} (${a.aspect})`); continue; }
      if (['طويل', 'tall'].includes(w) && a.aspect <= 0.77) { score += 20; why.push(`${w} (${a.aspect})`); continue; }
      if (['صورة', 'صور', 'image', 'photo'].includes(w) && a.type === 'raster') { score += 10; why.push(`${w} (${a.type})`); continue; }
      if (normalise(a.name).includes(w)) { score += 30; why.push(`الاسم فيه «${w}»`); continue; }
    }
    return { ...a, score, why };
  }).filter((a) => a.score > 0).sort((x, y) => y.score - x.score);
}

// Visual similarity: how much of each image's colour mass lands on a colour close to one in the
// other, plus shape and light. Comparing exact hex codes alone scored two nearly identical blues as
// 0% — the distance has to allow for colours that are close, not identical.
export function similarAssets(index, id, limit = 5) {
  const base = index.find((a) => a.id === id);
  if (!base) return [];
  const rgb = (hex) => {
    const c = String(hex).replace('#', '');
    return { r: parseInt(c.slice(0, 2), 16), g: parseInt(c.slice(2, 4), 16), b: parseInt(c.slice(4, 6), 16) };
  };
  const colourScore = (a, b) => {
    let total = 0;
    for (const ca of a.colours) {
      const pa = rgb(ca.hex);
      let best = 0;
      for (const cb of b.colours) {
        const pb = rgb(cb.hex);
        const d = Math.sqrt((pa.r - pb.r) ** 2 + (pa.g - pb.g) ** 2 + (pa.b - pb.b) ** 2) / 441;
        const sim = 1 - d;
        best = Math.max(best, Math.min(ca.share, cb.share) * sim);
      }
      total += best;
    }
    return Math.min(1, total / 100);
  };
  return index.filter((a) => a.id !== id).map((a) => {
    const cs = colourScore(base, a);
    const shapeScore = 1 - Math.min(1, Math.abs(base.aspect - a.aspect) / Math.max(base.aspect, a.aspect, 0.01));
    const lightScore = 1 - Math.min(1, Math.abs(base.light - a.light));
    const score = Math.round((cs * 0.6 + shapeScore * 0.2 + lightScore * 0.2) * 100);
    return { ...a, score, why: [`لون ${Math.round(cs * 100)}% · شكل ${Math.round(shapeScore * 100)}% · ضوء ${Math.round(lightScore * 100)}%`] };
  }).sort((x, y) => y.score - x.score).slice(0, limit);
}
