// Text Engine — Arabic/English text layout with RTL support and real canvas rendering.
import { makeCanvas } from './canvas-factory.js';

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

export function fontStack(family) {
  const all = [...ARABIC_FONTS, ...LATIN_FONTS];
  return (all.find((f) => f.family === family) || all[0]).stack;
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
    }
    if (current) lines.push(current);
  }
  return lines;
}

export function layoutText(layer) {
  const canvas = makeCanvas(4, 4);
  const ctx = canvas.getContext('2d');
  ctx.font = `${layer.size}px ${fontStack(layer.font)}`;
  const maxWidth = Math.max(20, layer.w - 8);
  const lines = wrapLines(ctx, layer.text, maxWidth);
  const lineH = layer.size * layer.lineHeight;
  const widths = lines.map((l) => ctx.measureText(l).width);
  return { lines, lineH, widths, textWidth: Math.max(...widths, 0), textHeight: lines.length * lineH };
}

export function drawTextLayer(ctx, layer) {
  const { lines, lineH } = layoutText(layer);
  ctx.save();
  ctx.font = `${layer.size}px ${fontStack(layer.font)}`;
  ctx.fillStyle = layer.color;
  ctx.textBaseline = 'middle';
  ctx.direction = layer.direction === 'ltr' ? 'ltr' : 'rtl';
  ctx.textAlign = layer.align === 'left' ? 'left' : layer.align === 'right' ? 'right' : 'center';
  const x = layer.align === 'left' ? 4 : layer.align === 'right' ? layer.w - 4 : layer.w / 2;
  const totalH = lines.length * lineH;
  let y = (layer.h - totalH) / 2 + lineH / 2;
  for (const line of lines) {
    ctx.fillText(line, x, y);
    y += lineH;
  }
  ctx.restore();
}

export function renderTextLayer(layer) {
  const key = JSON.stringify([layer.text, layer.font, layer.size, layer.color, layer.align, layer.direction, layer.lineHeight, layer.w, layer.h]);
  if (layer._textKey === key && layer._textCanvas) return layer._textCanvas;
  const canvas = makeCanvas(layer.w, layer.h);
  drawTextLayer(canvas.getContext('2d'), layer);
  layer._textKey = key;
  layer._textCanvas = canvas;
  return canvas;
}
