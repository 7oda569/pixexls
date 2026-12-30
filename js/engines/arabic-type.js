// Arabic typography — the parts the browser does NOT do for you.
// Canvas already shapes Arabic correctly, so nothing here re-shapes letters. What it does:
//   · stop letter-spacing from cutting the joins
//   · measure a line the way the browser will draw it
//   · break lines on real words and justify with kashida (tatweel), not by stretching gaps
//   · check whether the chosen font actually has the characters the text needs
//   · keep digits and mixed-direction runs readable
// No dependencies: every function is plain JS over Canvas metrics, so nothing is added to the page.

export const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
export const KASHIDA = '\u0640';
const LRI = '\u2066';
const PDI = '\u2069';

export const isArabic = (text) => ARABIC_RE.test(String(text || ''));

// Letters that do not connect to the letter after them: a kashida placed after these would break
// the word apart instead of extending it.
const NON_JOINING = new Set(['ا', 'أ', 'إ', 'آ', 'د', 'ذ', 'ر', 'ز', 'و', 'ؤ', 'ة', 'ء']);

// A kashida is only legal between two letters that both connect, and never at the edges of a word.
export function kashidaPositions(text) {
  const chars = [...String(text || '')];
  const out = [];
  for (let i = 1; i < chars.length - 1; i += 1) {
    const prev = chars[i - 1];
    const cur = chars[i];
    const next = chars[i + 1];
    if (cur === ' ') continue;
    if (prev === ' ' || next === ' ') continue;
    if (!ARABIC_RE.test(prev) || !ARABIC_RE.test(next)) continue;
    if (NON_JOINING.has(prev)) continue;
    if (NON_JOINING.has(cur)) continue;
    out.push(i);
  }
  return out;
}

// Insert kashidas until the line reaches the target width. Returns the widest version that fits.
export function justifyKashida(text, targetWidth, measure, { maxAdd = 8 } = {}) {
  const base = measure(text);
  if (!Number.isFinite(targetWidth) || targetWidth <= base || maxAdd <= 0) return { text, added: 0, width: base };
  const spots = kashidaPositions(text);
  if (!spots.length) return { text, added: 0, width: base, reason: 'noPositions' };
  const chars = [...String(text)];
  let best = { text, added: 0, width: base };
  // Spread the additions over the word positions instead of stacking them all in one place.
  for (let round = 1; round <= maxAdd; round += 1) {
    const copy = [...chars];
    const picks = spots.filter((_, i) => i % Math.max(1, Math.ceil(spots.length / round)) === 0).slice(0, round);
    for (const at of picks.sort((a, b) => b - a)) copy.splice(at, 0, KASHIDA);
    const candidate = copy.join('');
    const width = measure(candidate);
    if (width <= targetWidth + 0.5) best = { text: candidate, added: picks.length, width };
    else break;
  }
  return best;
}

// Break on words (Intl.Segmenter knows where an Arabic word ends), never mid-word.
export function wrapLines(text, maxWidth, measure) {
  const paragraphs = String(text || '').split('\n');
  const lines = [];
  const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ar', { granularity: 'word' }) : null;
  for (const para of paragraphs) {
    const words = segmenter ? [...segmenter.segment(para)].filter((s) => s.segment.trim()).map((s) => s.segment) : para.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); continue; }
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next) <= maxWidth || !line) line = next;
      else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
  }
  return lines;
}

// Justify every line except the last one of each paragraph, which Arabic keeps short.
export function justifyBlock(text, width, measure, opts = {}) {
  const lines = wrapLines(text, width, measure);
  return lines.map((line, i) => {
    const last = i === lines.length - 1;
    if (last) return { text: line, added: 0, width: measure(line) };
    return justifyKashida(line, width, measure, opts);
  });
}

// ---- digits ---------------------------------------------------------------------------------
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EN_DIGITS = '0123456789';
export function toArabicDigits(text) {
  return String(text || '').replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
}
export function toWesternDigits(text) {
  return String(text || '').replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
}

// ---- mixed direction ------------------------------------------------------------------------
// Latin runs inside an Arabic line are wrapped in isolates so the bidi algorithm cannot move the
// punctuation to the wrong end. Cheap, standard, and it survives copy-paste.
export function isolateLtrRuns(text) {
  return String(text || '').replace(/[A-Za-z][A-Za-z0-9@._\-/:%+#]*(\s+[A-Za-z0-9@._\-/:%+#]+)*/g, (m) => `${LRI}${m}${PDI}`);
}

// ---- font coverage ---------------------------------------------------------------------------
// A missing character and the guaranteed-missing U+FFFF draw the same tofu. Comparing the two
// canvases is a real test, not a guess from the font's name.
// How to name a character in a warning: a private-use or control code has no visible glyph, so the
// message says "U+E000" instead of an empty pair of quotes.
export function glyphLabel(ch) {
  const cp = ch.codePointAt(0);
  const printable = cp > 0x20 && !(cp >= 0x7f && cp <= 0xa0) && !(cp >= 0xe000 && cp <= 0xf8ff);
  return printable ? ch : `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
}

// Characters that never draw a glyph of their own: spaces, marks that combine with the letter before
// them (Arabic harakat, Hebrew points), joiners, and variation selectors. Checking them reported a
// false "missing" for every fatha and every ZWJ, which is exactly the noise that makes a warning
// useless. Emoji are skipped too: a checker running on a machine without an emoji font draws a box
// for a character the user's phone renders fine.
const NEVER_OWN_GLYPH = /[\s\u200B-\u200F\u2060-\u206F\uFE00-\uFE0F\uFEFF]/;
const COMBINING = /\p{M}/u;
const PICTO = /\p{Extended_Pictographic}/u;

export function probeMissing(text, drawGlyph) {
  const tofu = drawGlyph('\uFFFF');
  const chars = [...new Set([...String(text || '')])]
    .filter((c) => !NEVER_OWN_GLYPH.test(c) && !COMBINING.test(c) && !PICTO.test(c));
  return chars.filter((c) => {
    const sig = drawGlyph(c);
    return !!sig && !!tofu && sig === tofu;
  });
}

// Canvas measurer for one font/size — the same call the renderer makes, so the numbers match.
export function canvasMeasurer(font, size, { weight = '', style = '' } = {}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const spec = `${style} ${weight} ${size}px ${font}`.trim().replace(/\s+/g, ' ');
  ctx.font = spec;
  const measure = (text) => ctx.measureText(String(text || '')).width;
  measure.metrics = (text) => {
    const m = ctx.measureText(String(text || ''));
    return {
      width: m.width,
      actualLeft: m.actualBoundingBoxLeft || 0,
      actualRight: m.actualBoundingBoxRight || 0,
      ascent: m.actualBoundingBoxAscent || 0,
      descent: m.actualBoundingBoxDescent || 0
    };
  };
  measure.lineHeight = (multiplier = 1.35) => Math.round(size * multiplier);
  measure.drawGlyph = (ch) => {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    g.font = spec;
    g.fillStyle = '#000';
    g.fillText(ch, 2, 24);
    const data = g.getImageData(0, 0, 32, 32).data;
    let hash = 0;
    for (let i = 3; i < data.length; i += 4) hash = (hash * 31 + data[i]) >>> 0;
    return String(hash);
  };
  return measure;
}
