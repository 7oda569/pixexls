// Text Engine — Arabic/English text layout with RTL support and real canvas rendering.
import { makeCanvas } from './canvas-factory.js';
import { gradientStyle } from './shape-engine.js';

export const ARABIC_FONTS = [
  { family: 'Cairo', ar: 'القاهرة', stack: 'Cairo, "Noto Kufi Arabic", sans-serif' },
  { family: 'Tajawal', ar: 'تجوال', stack: 'Tajawal, Cairo, sans-serif' },
  { family: 'Almarai', ar: 'المراعي', stack: 'Almarai, Cairo, sans-serif' },
  { family: 'Noto Kufi Arabic', ar: 'نوتو كوفي', stack: '"Noto Kufi Arabic", Cairo, sans-serif' },
  { family: 'Reem Kufi', ar: 'ريم كوفي', stack: '"Reem Kufi", Cairo, sans-serif' },
  { family: 'Amiri', ar: 'أميري (نسخ)', stack: 'Amiri, serif' }
];

export const LATIN_FONTS = [
  { family: 'Cairo', ar: 'Cairo', stack: 'Cairo, sans-serif' },
  { family: 'system', ar: 'System', stack: 'system-ui, -apple-system, sans-serif' },
  { family: 'monospace', ar: 'Mono', stack: 'ui-monospace, Menlo, monospace' }
];

// Canvas letter spacing where the browser supports it. Arabic is exempt on purpose: the browser
// shapes the joins, and spacing them apart cuts the word in pieces. An Arabic layer renders at 0.
const ARABIC_TEXT_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
export function applyLetterSpacing(ctx, layer) {
  const arabic = ARABIC_TEXT_RE.test(String(layer && layer.text || ''));
  const spacing = arabic ? 0 : Number(layer.letterSpacing) || 0;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  return spacing;
}

export function fontStack(family) {
  const all = [...ARABIC_FONTS, ...LATIN_FONTS];
  return (all.find((f) => f.family === family) || all[0]).stack;
}

// Characters the chosen font cannot draw. The browser draws a hollow box (tofu) for a missing glyph,
// so the check renders each character and compares it with the font's own "notdef" box: same width
// and same ink means the font has no drawing for it. A design must never be exported with a box in it
// and no warning — that is what this exists for.
const _glyphCache = new Map();
export function missingGlyphs(text, family, size = 48) {
  try {
    const fam = fontStack(family);
    const key = `${fam}|${size}`;
    let cache = _glyphCache.get(key);
    if (!cache) {
      const cv = document.createElement('canvas');
      cv.width = 220; cv.height = 80;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      const sig = (ch) => {
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.font = `${size}px ${fam}`;
        ctx.fillStyle = '#000';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(ch, 10, 60);
        const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
        let ink = 0;
        let hash = 0;
        for (let i = 3; i < d.length; i += 4) {
          if (d[i] > 40) { ink += 1; hash = (hash * 31 + i) % 2147483647; }
        }
        return { w: Math.round(ctx.measureText(ch).width * 100) / 100, ink, hash };
      };
      cache = { sig, notdef: sig('\uE000'), map: new Map() };
      _glyphCache.set(key, cache);
    }
    const out = [];
    const seen = new Set();
    for (const ch of String(text || '')) {
      if (seen.has(ch) || /\s/.test(ch)) continue;
      seen.add(ch);
      let got = cache.map.get(ch);
      if (!got) { got = cache.sig(ch); cache.map.set(ch, got); }
      const same = got.w === cache.notdef.w && got.ink === cache.notdef.ink && got.hash === cache.notdef.hash;
      if (same) out.push(ch);
    }
    return out;
  } catch { return []; }
}

export function wrapLines(ctx, text, maxWidth) {
  const paragraphs = String(text ?? '').split('\n');
  const lines = [];
  for (const para of paragraphs) {
    if (!para) { lines.push(''); continue; }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
      // A single word wider than the box used to run straight out of it. Break it by character so
      // the text stays inside its own bounds, which is what a poster needs.
      while (ctx.measureText(current).width > maxWidth && current.length > 1) {
        let cut = current.length - 1;
        while (cut > 1 && ctx.measureText(current.slice(0, cut)).width > maxWidth) cut -= 1;
        lines.push(current.slice(0, cut));
        current = current.slice(cut);
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

// ---------- rich text (per-range styling) ----------
export function fontString(style, layer) {
  const size = style.size || layer.size;
  const family = fontStack(style.font || layer.font);
  return `${style.italic ? 'italic ' : ''}${style.bold ? '700 ' : '400 '}${size}px ${family}`;
}

function runFor(runs, index, layer) {
  const run = runs.find((r) => index >= r.start && index < r.end);
  return {
    bold: run?.bold ?? !!layer.bold,
    italic: run?.italic ?? !!layer.italic,
    color: run?.color || layer.color,
    size: run?.size || layer.size,
    font: run?.font || layer.font
  };
}

function sameStyle(a, b) {
  return a.bold === b.bold && a.italic === b.italic && a.color === b.color &&
    a.size === b.size && a.font === b.font;
}

export function parseSegments(layer) {
  const text = String(layer.text ?? '');
  const runs = Array.isArray(layer.runs) ? layer.runs : [];
  const segments = [];
  let i = 0;
  while (i < text.length) {
    const style = runFor(runs, i, layer);
    let j = i + 1;
    while (j < text.length && sameStyle(style, runFor(runs, j, layer))) j += 1;
    segments.push({ text: text.slice(i, j), ...style });
    i = j;
  }
  return segments;
}

function tokenize(str) {
  return str.match(/\s+|[^\s]+/g) || [];
}

export function layoutRich(layer) {
  const canvas = makeCanvas(4, 4);
  const ctx = canvas.getContext('2d');
  const maxWidth = Math.max(20, layer.w - 8);
  const lines = [];
  let current = { segments: [], width: 0, height: 0 };
  // A line's height never drops below the layer's own line height: an empty line used to come out
  // 0 tall, and the line after it was drawn on the same baseline (the overlap the audit found).
  const lineHeightFactor = Number(layer.lineHeight) || 1.35;
  const minLineH = Math.max(1, (Number(layer.size) || 12) * lineHeightFactor);
  const pushLine = () => {
    current.height = Math.max(current.height, minLineH);
    lines.push(current);
    current = { segments: [], width: 0, height: 0 };
  };
  for (const seg of parseSegments(layer)) {
    const parts = seg.text.split('\n');
    parts.forEach((part, index) => {
      if (index > 0) pushLine();
      for (const token of tokenize(part)) {
        ctx.font = fontString(seg, layer);
        let rest = token;
        // Break a token that cannot fit on a line of its own, one character at a time.
        while (rest) {
          const width = ctx.measureText(rest).width;
          if (current.width + width <= maxWidth) {
            current.segments.push({ text: rest, width, style: seg });
            current.width += width;
            current.height = Math.max(current.height, seg.size * lineHeightFactor);
            break;
          }
          if (current.segments.length) { pushLine(); continue; }
          let cut = rest.length - 1;
          while (cut > 1 && ctx.measureText(rest.slice(0, cut)).width > maxWidth) cut -= 1;
          const head = rest.slice(0, cut);
          current.segments.push({ text: head, width: ctx.measureText(head).width, style: seg });
          current.width += ctx.measureText(head).width;
          current.height = Math.max(current.height, seg.size * lineHeightFactor);
          pushLine();
          rest = rest.slice(cut);
        }
      }
    });
  }
  pushLine();
  return { lines, maxWidth };
}

export function drawRichText(ctx, layer) {
  const { lines } = layoutRich(layer);
  // A gradient on the layer paints the whole rich-text block with that fill.
  // Only a layer that actually carries a gradient gets one: asking for a gradient on a plain layer
  // used to hand back a paint the canvas rejects, and the text came out invisible.
  const richGradient = layer.gradient ? gradientStyle(ctx, layer, layer.w, layer.h) : null;
  const total = lines.reduce((sum, line) => sum + (line.height || layer.size * lineHeightFactor), 0);
  ctx.save();
  // Nothing paints outside the layer's own box: a poster can never have one layer's words sitting
  // on top of the layer below it.
  ctx.beginPath();
  ctx.rect(0, 0, Math.max(1, layer.w), Math.max(1, layer.h));
  ctx.clip();
  applyLetterSpacing(ctx, layer);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.direction = layer.direction === 'ltr' ? 'ltr' : 'rtl';
  // If the block is taller than the box, shrink it to fit instead of letting the last lines get
  // clipped away — a poster headline that silently loses a line is worse than a smaller one.
  const fitScale = total > layer.h - 8 ? Math.max(0.35, (layer.h - 8) / Math.max(1, total)) : 1;
  if (fitScale < 1) ctx.scale(fitScale, fitScale);
  let y = verticalStart(layer, total);
  for (const line of lines) {
    const height = line.height || layer.size * lineHeightFactor;
    const cy = y + height / 2;
    let x;
    if (layer.align === 'left') x = 4;
    else if (layer.align === 'right') x = layer.w - 4;
    else x = (layer.w + line.width) / 2;
    const order = layer.direction === 'ltr' ? line.segments : [...line.segments].reverse();
    for (const seg of order) {
      ctx.font = fontString(seg.style, layer);
      // A segment without its own colour takes the layer's fill. Leaving it undefined kept whatever
      // fillStyle was last set, which painted the text in the wrong colour (or invisible on white).
      ctx.fillStyle = richGradient || seg.style.color || layer.fill || '#000000';
      if (layer.direction === 'ltr') {
        ctx.fillText(seg.text, x, cy);
        x += seg.width;
      } else {
        x -= seg.width;
        ctx.fillText(seg.text, x, cy);
      }
    }
    y += height;
  }
  ctx.restore();
}

// Where the block of text starts inside the layer box.
export function verticalStart(layer, totalHeight) {
  const mode = layer.verticalAlign || 'middle';
  if (mode === 'top') return 4;
  if (mode === 'bottom') return Math.max(4, layer.h - totalHeight - 4);
  return (layer.h - totalHeight) / 2;
}

export function layoutText(layer) {
  const canvas = makeCanvas(4, 4);
  const ctx = canvas.getContext('2d');
  applyLetterSpacing(ctx, layer);
  ctx.font = `${layer.size}px ${fontStack(layer.font)}`;
  const maxWidth = Math.max(20, layer.w - 8);
  const lines = wrapLines(ctx, layer.text, maxWidth);
  const lineH = layer.size * (Number(layer.lineHeight) || 1.35);
  const widths = lines.map((l) => ctx.measureText(l).width);
  return { lines, lineH, widths, textWidth: Math.max(...widths, 0), textHeight: lines.length * lineH };
}

// Largest size at which the wrapped text still fits inside the layer's box. Binary search on the
// size, because wrapping changes with it — measuring once and scaling is wrong for multi-line text.
export function fitTextSize(layer, { min = 6, max = 400, padding = 4 } = {}) {
  const probe = { ...layer };
  const fits = (size) => {
    probe.size = size;
    const out = layoutText(probe);
    return out.textWidth <= Math.max(8, layer.w - padding * 2) && out.textHeight <= Math.max(8, layer.h - padding * 2);
  };
  if (fits(max)) return { size: max, exact: true };
  if (!fits(min)) return { size: min, exact: false };
  let lo = min, hi = max;
  for (let i = 0; i < 24; i += 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid)) lo = mid; else hi = mid - 1;
  }
  probe.size = lo;
  const out = layoutText(probe);
  return { size: lo, width: out.textWidth, height: out.textHeight, exact: true };
}

export function drawTextLayer(ctx, layer) {
  if (Array.isArray(layer.runs) && layer.runs.length) { drawRichText(ctx, layer); return; }
  const { lines, lineH } = layoutText(layer);
  ctx.save();
  applyLetterSpacing(ctx, layer);
  ctx.font = `${layer.size}px ${fontStack(layer.font)}`;
  ctx.fillStyle = gradientStyle(ctx, layer, layer.w, layer.h) || layer.color;
  ctx.textBaseline = 'middle';
  ctx.direction = layer.direction === 'ltr' ? 'ltr' : 'rtl';
  ctx.textAlign = layer.align === 'left' ? 'left' : layer.align === 'right' ? 'right' : 'center';
  const x = layer.align === 'left' ? 4 : layer.align === 'right' ? layer.w - 4 : layer.w / 2;
  const totalH = lines.length * lineH;
  let y = verticalStart(layer, totalH) + lineH / 2;
  for (const line of lines) {
    ctx.fillText(line, x, y);
    y += lineH;
  }
  ctx.restore();
}

export function renderTextLayer(layer) {
  const key = JSON.stringify([layer.text, layer.font, layer.size, layer.color, layer.align, layer.direction,
    layer.lineHeight, layer.w, layer.h, layer.bold, layer.italic, layer.runs,
    layer.letterSpacing || 0, layer.verticalAlign || 'middle', layer.gradient || null]);
  if (layer._textKey === key && layer._textCanvas) return layer._textCanvas;
  const canvas = makeCanvas(layer.w, layer.h);
  drawTextLayer(canvas.getContext('2d'), layer);
  layer._textKey = key;
  layer._textCanvas = canvas;
  return canvas;
}
