// Print preflight — the three things a print shop checks before it prints anything:
// a picture with too few pixels, a font the file names but nobody has, and an element that will be
// cut by the trim. Everything here is measured from the document's own geometry and the real pixel
// size of each picture, never from what the screen looks like.
//
// The document is pixel-only, so the print size has to come from outside: pick the paper, and the
// same 2480px canvas is 300ppi on A4 and 122ppi on A2. That ratio is the whole reason a design that
// looks sharp on screen prints soft — so it is the first number this engine reports.

import { ARABIC_FONTS, LATIN_FONTS } from './text-engine.js';

export const PAPER_MM = {
  A6: { w: 105, h: 148 },
  A5: { w: 148, h: 210 },
  A4: { w: 210, h: 297 },
  A3: { w: 297, h: 420 },
  A2: { w: 420, h: 594 },
  letter: { w: 215.9, h: 279.4 }
};

const MM_PER_INCH = 25.4;

// Pixels per inch of the design once it is laid on this paper. Both directions are reported by the
// caller; the engine keeps the horizontal one because it is what dpi maths uses.
export function ppiFor(doc, paper) {
  const W = Number(doc && doc.width) || 1;
  const pw = Number(paper && paper.w) || 0;
  if (!pw) return 0;
  return W / (pw / MM_PER_INCH);
}

// An image is sharp enough when every inch of paper under it gets `target` of the file's own pixels.
// A layer 2000px wide on A4 (300ppi) is 6.67in of paper, so it needs 2000 native pixels; at 480
// native it prints at 72dpi.
export function imageDpi(layer, natural, ppi) {
  const lw = Number(layer && layer.w) || 0;
  const nw = Number(natural && natural.w) || 0;
  if (!lw || !nw || !ppi) return null;
  const inches = lw / ppi;
  return nw / inches;
}

// Where a layer sits relative to the paper, in millimetres of paper. Negative values are off the
// sheet. `bleed` is how far past the trim the sheet is printed; `safe` is how far inside it text
// should stay.
export function placeLayer(layer, { doc, paper, ppi, bleedMm = 3, safeMm = 5 }) {
  const W = Number(doc.width) || 1, H = Number(doc.height) || 1;
  const toMm = (px) => (px / ppi) * MM_PER_INCH;
  const x = Number(layer.x) || 0, y = Number(layer.y) || 0;
  const w = Number(layer.w) || 0, h = Number(layer.h) || 0;
  const pageW = Number(paper.w) || 0, pageH = Number(paper.h) || 0;
  const outLeft = toMm(-x);
  const outTop = toMm(-y);
  const outRight = toMm(x + w - W);
  const outBottom = toMm(y + h - H);
  const outside = Math.max(0, outLeft, outTop, outRight, outBottom);
  const inset = Math.min(toMm(x), toMm(y), toMm(W - (x + w)), toMm(H - (y + h)));
  return {
    pageW, pageH,
    outsideMm: Math.round(outside * 10) / 10,
    insetMm: Math.round(inset * 10) / 10,
    fullyOutside: x + w <= 0 || y + h <= 0 || x >= W || y >= H,
    beyondBleed: outside > bleedMm + 0.05,
    cutsTrim: outside > 0.05,
    insideSafe: inset >= safeMm
  };
}

/**
 * Run every check. `natural(layer)` returns the picture's own pixel size ({w,h}) or null when it
 * could not be decoded — a picture nobody could measure is reported as unmeasured, never as fine.
 */
export function preflight(doc, opts = {}) {
  const paper = opts.paper && opts.paper.w ? opts.paper : PAPER_MM.A4;
  const targetDpi = Number(opts.targetDpi) || 300;
  const bleedMm = Number.isFinite(opts.bleedMm) ? Number(opts.bleedMm) : 3;
  const safeMm = Number.isFinite(opts.safeMm) ? Number(opts.safeMm) : 5;
  const families = Array.isArray(opts.families) ? opts.families : null;
  const natural = typeof opts.natural === 'function' ? opts.natural : () => null;

  const ppi = ppiFor(doc, paper);
  const issues = [];
  const counts = { images: 0, texts: 0, unmeasured: 0 };
  const layers = (doc && doc.layers) || [];

  // The paper has to match the canvas, or everything above is measured against a wrong scale.
  const docRatio = (Number(doc.width) || 1) / (Number(doc.height) || 1);
  const paperRatio = (paper.w || 1) / (paper.h || 1);
  const ratioErr = Math.abs(docRatio - paperRatio) / paperRatio;
  if (ratioErr > 0.02) {
    issues.push({
      kind: 'paper-shape', severity: 'warn', value: Math.round(ratioErr * 1000) / 10, unit: '%',
      title: 'شكل المستند مش زي الورق',
      detail: `المستند ${doc.width}×${doc.height} (نسبة ${docRatio.toFixed(2)}) والورق ${paper.w}×${paper.h} مم (نسبة ${paperRatio.toFixed(2)}) — الفرق ${Math.round(ratioErr * 1000) / 10}%. يعني في شريط زيادة على جنب أو قص غير متساوي.`
    });
  }

  for (const layer of layers) {
    const place = placeLayer(layer, { doc, paper, ppi, bleedMm, safeMm });
    const name = layer.name || layer.type;

    if (place.fullyOutside) {
      issues.push({
        kind: 'outside-page', severity: 'error', layerId: layer.id, layerName: name,
        value: place.outsideMm, unit: 'مم',
        title: 'برّه الصفحة خالص',
        detail: `«${name}» كله برّه حدود الورق (${place.outsideMm} مم لبرّه) — مش هيتطبع ولا هيبان.`
      });
      continue;
    }
    if (place.beyondBleed) {
      issues.push({
        kind: 'beyond-bleed', severity: 'warn', layerId: layer.id, layerName: name,
        value: place.outsideMm, unit: 'مم',
        title: 'بعد منطقة الـbleed',
        detail: `«${name}» طالع ${place.outsideMm} مم برّه القص، والـbleed ${bleedMm} مم — الجزء اللي بعد ${bleedMm} مم ممكن يتقص غلط.`
      });
    } else if (place.cutsTrim) {
      issues.push({
        kind: 'cuts-trim', severity: 'note', layerId: layer.id, layerName: name,
        value: place.outsideMm, unit: 'مم',
        title: 'بيتقطع عند القص',
        detail: `«${name}» بيمتد ${place.outsideMm} مم برّه القص — ده عادي لو الخلفية أو الصورة مقصود إنها تطلع للحد، وجوّه الـbleed (${bleedMm} مم).`
      });
    }

    if (layer.type === 'text') {
      counts.texts++;
      const fam = layer.font || 'Cairo';
      if (families && !families.includes(fam) && fam !== 'system' && fam !== 'monospace') {
        issues.push({
          kind: 'font-missing', severity: 'error', layerId: layer.id, layerName: name,
          value: fam,
          title: 'خط مش موجود',
          detail: `«${name}» مكتوب بخط «${fam}» وده مش من الخطوط اللي البرنامج معاه — هيتعرض بخط بديل، والحروف هتتحرك.`
        });
      }
      if (!place.insideSafe) {
        issues.push({
          kind: 'text-near-trim', severity: 'warn', layerId: layer.id, layerName: name,
          value: Math.round(place.insetMm * 10) / 10, unit: 'مم',
          title: 'النص قريب من القص',
          detail: `«${name}» أقرب حرف فيه ${Math.round(place.insetMm * 10) / 10} مم من حد الورق، والمساحة الآمنة ${safeMm} مم — ممكن يتقص.`
        });
      }
    }

    if (layer.type === 'raster') {
      const pic = natural(layer);
      if (!pic || !pic.w || !pic.h) {
        // A picture that could not be decoded has no measured resolution. Saying "fine" would be a lie.
        if (hasPicture(layer)) { counts.unmeasured++; }
      } else {
        counts.images++;
        const dpi = imageDpi(layer, pic, ppi);
        if (dpi && dpi < targetDpi) {
          const need = Math.ceil((layer.w / ppi) * targetDpi);
          const severity = dpi < targetDpi * 0.5 ? 'error' : 'warn';
          issues.push({
            kind: 'image-dpi', severity, layerId: layer.id, layerName: name,
            value: Math.round(dpi), unit: 'dpi',
            title: 'صورة دقتها قليلة للطباعة',
            detail: `«${name}» ${pic.w}×${pic.h} بكسل متحطة على ${Math.round((layer.w / ppi) * 25.4)} مم → ${Math.round(dpi)} dpi، والمطلوب ${targetDpi}. محتاج صورة عرضها ${need} بكسل على الأقل.`
          });
        }
      }
    }
  }

  if (!layers.length) {
    issues.push({ kind: 'empty', severity: 'note', title: 'مفيش حاجة تفحصها', detail: 'المستند فاضي — ضيف طبقات الأول.' });
  }
  if (counts.unmeasured) {
    issues.push({
      kind: 'unmeasured', severity: 'warn', value: counts.unmeasured,
      title: 'صور مش مقاسة',
      detail: `${counts.unmeasured} صورة مقدرتش أقرا مقاسها الحقيقي، فدقتها مش متأكدة — مش بقول عليها سليمة.`
    });
  }

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warns = issues.filter((i) => i.severity === 'warn').length;
  return {
    verdict: errors ? 'blocked' : warns ? 'minor' : 'ok',
    errors, warns,
    notes: issues.length - errors - warns,
    issues,
    counts,
    ppi: Math.round(ppi),
    paper: { w: paper.w, h: paper.h },
    bleedMm, safeMm, targetDpi,
    doc: { width: doc.width, height: doc.height, layers: layers.length }
  };
}

function hasPicture(layer) {
  return (layer.ops || []).some((op) => op && op.type === 'image' && op.src);
}

// The picture's own pixels, decoded from the layer's first image op. Cached per src so ten layers
// using the same file are decoded once.
export function naturalSizer() {
  const cache = new Map();
  return async (layer) => {
    const op = (layer.ops || []).find((o) => o && o.type === 'image' && o.src);
    if (!op) return null;
    if (cache.has(op.src)) return cache.get(op.src);
    const size = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => resolve(null);
      img.src = op.src;
    });
    cache.set(op.src, size);
    return size;
  };
}

export function reportLines(report, ar = true) {
  const L = (a, e) => (ar ? a : e);
  const head = `${L('فحص الطباعة', 'Print preflight')} · ${report.paper.w}×${report.paper.h}${L(' مم', 'mm')} · ${report.ppi} ppi · ${L('المطلوب', 'target')} ${report.targetDpi} dpi`;
  const body = report.issues.map((i) => `[${i.severity}] ${i.title} — ${i.detail}`);
  return [head, ...body].join('\n');
}

// The families this build actually ships (self-hosted, see fonts/fonts.css). A document that names
// anything else will be rendered in a fallback, so it is a blocking problem, not a style note.
export const APP_FAMILIES = [...new Set([...ARABIC_FONTS, ...LATIN_FONTS].map((f) => f.family))];

// Which paper the document is most likely headed for: the preset whose shape it matches. A design
// 800x600 is 4:3, which no paper is; the closest preset is stated rather than assumed silently.
export function paperForDoc(doc) {
  const W = Number(doc && doc.width) || 1, H = Number(doc && doc.height) || 1;
  const ratio = W / H;
  let best = null;
  for (const [key, p] of Object.entries(PAPER_MM)) {
    const diff = Math.abs(p.w / p.h - ratio) / (p.w / p.h);
    if (!best || diff < best.diff) best = { key, paper: p, diff };
  }
  // A 4:3 design is not "closest to Letter" in any useful sense — nothing matches, so say A4 (the
  // size most print shops in Egypt work in) and let the ratio warning carry the mismatch. Picking the
  // least-wrong preset would quietly change the ppi the design is judged at.
  if (!best || best.diff > 0.02) return { key: 'A4', paper: PAPER_MM.A4, diff: best ? best.diff : 1, matched: false };
  return { ...best, matched: true };
}

/**
 * The gate a print export goes through. Returns the report plus `blocked`: true only when something
 * would actually ruin the print (a font nobody has, a picture far below the target, a layer off the
 * sheet). Warnings do not block — a 200dpi picture is worth saying out loud, not worth refusing.
 */
export async function printGate(doc, { bleedPx = 0, targetDpi = 300, paper = null, families = APP_FAMILIES } = {}) {
  const pick = paper ? { key: 'custom', paper } : paperForDoc(doc);
  const ppi = ppiFor(doc, pick.paper);
  const bleedMm = ppi && bleedPx ? Math.round(((bleedPx / ppi) * MM_PER_INCH) * 10) / 10 : 3;
  const sizeOf = naturalSizer();
  const sizes = new Map();
  for (const layer of (doc && doc.layers) || []) {
    if (layer.type !== 'raster') continue;
    sizes.set(layer.id, await sizeOf(layer));
  }
  const report = preflight(doc, { paper: pick.paper, bleedMm, targetDpi, families, natural: (l) => sizes.get(l.id) || null });
  report.paperKey = pick.key;
  report.paperAssumed = !paper;
  report.paperMatched = paper ? true : !!pick.matched;
  report.blocking = report.issues.filter((i) => i.severity === 'error');
  return { blocked: report.blocking.length > 0, report };
}
