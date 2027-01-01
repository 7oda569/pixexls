// «الشكل اتغيّر ولا لأ؟» — a fingerprint of what the artboard actually looks like, and a pixel count
// between two of them. The render goes through the same flatten the exporter uses, so what is compared
// is what a person would see, not a different preview pipeline.
//
// The stop threshold is zero in principle: removing a layer nobody can see, or cropping pixels that fall
// outside the artboard, cannot change one visible pixel. Real compositing rounds, so the bar is a hair
// above zero — a mean of half a level out of 255, and at most a tenth of one percent of the pixels
// touched. Above that, the step changed the picture and gets put back.
import { flatten } from './export-engine.js';

export const LOOK_MAX = 256; // small enough to compare on a phone, big enough that a moved edge shows

export const LOOK_STOP = {
  meanDiff: 0.5, // average difference per channel, in levels out of 255
  changedPct: 0.1, // percent of pixels allowed to differ at all
  why: 'خطوة المفروض متغيّرش الشكل خالص: المتوسط نصف مستوى من ٢٥٥، وأقل من عُشر في المية من البكسلات.'
};

// One fingerprint of the artboard, downscaled to a fixed size so two of them line up pixel for pixel.
export function lookFingerprint(doc, { max = LOOK_MAX } = {}) {
  if (!doc) return { ok: false, reason: 'noDoc' };
  const scale = Math.min(1, max / Math.max(doc.width || 1, doc.height || 1));
  try {
    const canvas = flatten(doc, { scale, opaque: true });
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = img.data;
    // A fingerprint with one colour in it proves nothing: an empty canvas and a canvas that failed to
    // draw look the same. Say so instead of calling it «متطابق».
    let first = data[0]; let firstG = data[1]; let firstB = data[2]; let varies = false;
    for (let i = 4; i < data.length; i += 4) {
      if (data[i] !== first || data[i + 1] !== firstG || data[i + 2] !== firstB) { varies = true; break; }
    }
    return { ok: true, w: canvas.width, h: canvas.height, data, blank: !varies };
  } catch (err) {
    return { ok: false, reason: String((err && err.message) || err) };
  }
}

// Pixel-by-pixel between two fingerprints of the same artboard.
export function compareLooks(a, b, stop = LOOK_STOP) {
  if (!a || !b || !a.ok || !b.ok) return { ok: false, reason: 'noFingerprint' };
  if (a.w !== b.w || a.h !== b.h) return { ok: false, reason: 'sizeChanged', before: { w: a.w, h: a.h }, after: { w: b.w, h: b.h } };
  const n = a.w * a.h;
  let sum = 0; let changed = 0; let worst = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const dr = Math.abs(a.data[i] - b.data[i]);
    const dg = Math.abs(a.data[i + 1] - b.data[i + 1]);
    const db = Math.abs(a.data[i + 2] - b.data[i + 2]);
    const d = Math.max(dr, dg, db);
    sum += (dr + dg + db) / 3;
    if (d > 0) changed += 1;
    if (d > worst) worst = d;
  }
  const meanDiff = Math.round((sum / n) * 100) / 100;
  const changedPct = Math.round((changed / n) * 10000) / 100;
  return {
    ok: true,
    meanDiff,
    changedPct,
    changedPixels: changed,
    totalPixels: n,
    worst,
    pass: meanDiff <= stop.meanDiff && changedPct <= stop.changedPct,
    stop
  };
}

// One sentence with both ends of the number in it.
export function describeLook(cmp, lang = 'ar') {
  const ar = lang === 'ar';
  if (!cmp || !cmp.ok) {
    if (cmp && cmp.reason === 'sizeChanged') return ar ? 'مقاس الصورة اتغيّر — مش مقارنة صالحة.' : 'The picture size changed — not a valid comparison.';
    return ar ? 'مفيش مقارنة.' : 'No comparison.';
  }
  const head = ar
    ? `فرق الشكل ${cmp.meanDiff} مستوى من ٢٥٥ في المتوسط، و${cmp.changedPct}% من البكسلات اتغيّرت`
    : `${cmp.meanDiff} levels out of 255 average, ${cmp.changedPct}% of pixels changed`;
  const lim = cmp.stop || LOOK_STOP;
  return cmp.pass ? `${head} — جوّه الحد.` : `${head} — فوق الحد (${lim.meanDiff} مستوى و${lim.changedPct}%).`;
}
