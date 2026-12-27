// SVG writer — vector output: shapes stay vector, text stays real text, rasters embed as PNG.
// Layers that carry a mask or filters are rasterised so the file matches what you see.
import { layerBitmap } from './render-engine.js';
import { fontStack } from './text-engine.js';
import { layoutText, layoutRich } from './text-engine.js';
import { makeCanvas } from './canvas-factory.js';
import { pathToSvgD } from './path-engine.js';

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}

function transformFor(layer) {
  const cx = layer.x + layer.w / 2;
  const cy = layer.y + layer.h / 2;
  const parts = [`translate(${round(cx)} ${round(cy)})`];
  if (layer.rotation) parts.push(`rotate(${round(layer.rotation)})`);
  if (layer.scaleX !== 1 || layer.scaleY !== 1) parts.push(`scale(${round(layer.scaleX)} ${round(layer.scaleY)})`);
  parts.push(`translate(${round(-layer.w / 2)} ${round(-layer.h / 2)})`);
  return parts.join(' ');
}

function round(n) { return Math.round(n * 100) / 100; }

function styleFor(layer) {
  const bits = [];
  if (layer.opacity < 1) bits.push(`opacity:${round(layer.opacity)}`);
  if (layer.blend !== 'normal') bits.push(`mix-blend-mode:${layer.blend}`);
  return bits.length ? ` style="${bits.join(';')}"` : '';
}

function hasRasterOnlyEffects(layer) {
  return !!(layer.mask && layer.mask.ops.length) ||
    !!(layer.filters && Object.values(layer.filters).some((v) => v > 0)) ||
    !!(layer.adjust && (layer.adjust.brightness || layer.adjust.contrast || layer.adjust.saturation ||
      layer.adjust.hue || layer.adjust.levels || (layer.adjust.curves && layer.adjust.curves.length > 1)));
}

function textElement(layer, fillOverride) {
  const { lines, lineH } = layoutText(layer);
  const anchor = layer.align === 'left' ? 'start' : layer.align === 'right' ? 'end' : 'middle';
  const x = layer.align === 'left' ? 4 : layer.align === 'right' ? layer.w - 4 : layer.w / 2;
  const totalH = lines.length * lineH;
  const startY = (layer.h - totalH) / 2 + lineH / 2;
  const spans = lines.map((line, i) =>
    `<tspan x="${round(x)}" y="${round(startY + i * lineH)}">${esc(line)}</tspan>`).join('');
  return `<text font-family="${esc(fontStack(layer.font))}" font-size="${round(layer.size)}" fill="${fillOverride || layer.color}" ` +
    `text-anchor="${anchor}" dominant-baseline="middle" direction="${layer.direction}" ` +
    `xml:lang="${layer.direction === 'rtl' ? 'ar' : 'en'}">${spans}</text>`;
}

function gradientFill(defs, layer, id) {
  const g = layer.gradient;
  if (!g || !g.from || !g.to) return null;
  if (g.type === 'radial') {
    defs.push(`<radialGradient id="${id}" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${esc(g.from)}"/><stop offset="1" stop-color="${esc(g.to)}"/></radialGradient>`);
  } else {
    const a = ((g.angle || 0) * Math.PI) / 180;
    const dx = Math.cos(a) / 2, dy = Math.sin(a) / 2;
    const x1 = round(0.5 - dx), y1 = round(0.5 - dy), x2 = round(0.5 + dx), y2 = round(0.5 + dy);
    defs.push(`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${esc(g.from)}"/><stop offset="1" stop-color="${esc(g.to)}"/></linearGradient>`);
  }
  return `url(#${id})`;
}


// Rich text (layer.runs): every run becomes its own <tspan> with its real style.
function richTextElement(layer, fillOverride) {
  const { lines } = layoutRich(layer);
  const total = lines.reduce((sum, line) => sum + (line.height || layer.size * layer.lineHeight), 0);
  const anchor = layer.align === 'left' ? 'start' : layer.align === 'right' ? 'end' : 'middle';
  const x = layer.align === 'left' ? 4 : layer.align === 'right' ? layer.w - 4 : layer.w / 2;
  let y = (layer.h - total) / 2;
  const rows = lines.map((line) => {
    const height = line.height || layer.size * layer.lineHeight;
    const cy = y + height / 2;
    y += height;
    const segs = layer.direction === 'ltr' ? line.segments : [...line.segments].reverse();
    const spans = segs.map((seg) => {
      const st = seg.style || {};
      const bits = [`fill="${esc(fillOverride || st.color || layer.color)}"`];
      if (st.size) bits.push(`font-size="${round(st.size)}"`);
      if (st.bold) bits.push('font-weight="700"');
      if (st.italic) bits.push('font-style="italic"');
      if (st.font) bits.push(`font-family="${esc(fontStack(st.font))}"`);
      return `<tspan ${bits.join(' ')}>${esc(seg.text)}</tspan>`;
    }).join('');
    return `<text x="${round(x)}" y="${round(cy)}" text-anchor="${anchor}" dominant-baseline="middle" ` +
      `direction="${layer.direction}" xml:lang="${layer.direction === 'rtl' ? 'ar' : 'en'}">${spans}</text>`;
  }).join('');
  return rows;
}

export function buildSvg(doc) {
  const defs = [];
  const body = [];
  let gradSeq = 0;
  for (const layer of doc.layers) {
    if (layer.visible === false) continue;
    const tf = transformFor(layer);
    const style = styleFor(layer);
    if (layer.type === 'shape' && !hasRasterOnlyEffects(layer)) {
      const stroke = layer.strokeWidth > 0 ? ` stroke="${layer.stroke}" stroke-width="${round(layer.strokeWidth)}"` : '';
      const grad = layer.shape === 'line' ? null : gradientFill(defs, layer, `grad${++gradSeq}`);
      const fill = grad || layer.fill;
      if (layer.shape === 'line') {
        body.push(`<g transform="${tf}"${style}><line x1="0" y1="${round(layer.h / 2)}" x2="${round(layer.w)}" y2="${round(layer.h / 2)}" stroke="${layer.fill}" stroke-width="${round(Math.max(1, layer.strokeWidth || 4))}"/></g>`);
      } else if (layer.shape === 'ellipse') {
        body.push(`<g transform="${tf}"${style}><ellipse cx="${round(layer.w / 2)}" cy="${round(layer.h / 2)}" rx="${round(layer.w / 2)}" ry="${round(layer.h / 2)}" fill="${fill}"${stroke}/></g>`);
      } else {
        body.push(`<g transform="${tf}"${style}><rect x="0" y="0" width="${round(layer.w)}" height="${round(layer.h)}" rx="${round(layer.radius || 0)}" fill="${fill}"${stroke}/></g>`);
      }
      continue;
    }
    if (layer.type === 'path' && !hasRasterOnlyEffects(layer)) {
      const d = pathToSvgD(layer);
      if (d) {
        const fill = layer.fillEnabled === false ? 'none' : layer.fill;
        const stroke = layer.strokeWidth > 0 ? ` stroke="${layer.stroke}" stroke-width="${round(layer.strokeWidth)}"` : '';
        body.push(`<g transform="${tf}"${style}><path d="${d}" fill="${fill}"${stroke} stroke-linejoin="round" stroke-linecap="round"/></g>`);
      }
      continue;
    }
    if (layer.type === 'text' && !hasRasterOnlyEffects(layer)) {
      const textGrad = gradientFill(defs, layer, `grad${++gradSeq}`);
      const rich = Array.isArray(layer.runs) && layer.runs.length;
      body.push(`<g transform="${tf}"${style}>${rich ? richTextElement(layer, textGrad) : textElement(layer, textGrad)}</g>`);
      continue;
    }
    // everything else: embed the rendered layer as PNG
    const bitmap = layerBitmap(layer);
    if (!bitmap) continue;
    const png = bitmap.toDataURL('image/png');
    body.push(`<g transform="${tf}"${style}><image x="0" y="0" width="${round(layer.w)}" height="${round(layer.h)}" href="${png}" preserveAspectRatio="none"/></g>`);
  }
  let bg = '';
  if (doc.background === 'color') {
    bg = `<rect x="0" y="0" width="${doc.width}" height="${doc.height}" fill="${doc.backgroundColor}"/>`;
  } else if (doc.background === 'gradient' && doc.gradient && doc.gradient.from && doc.gradient.to) {
    const gid = 'bgGrad';
    const g = doc.gradient;
    if (g.type === 'radial') {
      defs.push(`<radialGradient id="${gid}" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${esc(g.from)}"/><stop offset="1" stop-color="${esc(g.to)}"/></radialGradient>`);
    } else {
      const a = ((g.angle || 0) * Math.PI) / 180;
      const dx = Math.cos(a) / 2, dy = Math.sin(a) / 2;
      defs.push(`<linearGradient id="${gid}" x1="${round(0.5 - dx)}" y1="${round(0.5 - dy)}" x2="${round(0.5 + dx)}" y2="${round(0.5 + dy)}"><stop offset="0" stop-color="${esc(g.from)}"/><stop offset="1" stop-color="${esc(g.to)}"/></linearGradient>`);
    }
    bg = `<rect x="0" y="0" width="${doc.width}" height="${doc.height}" fill="url(#${gid})"/>`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}">
<title>${esc(doc.name)}</title>
${defs.join('\n')}
${bg}
${body.join('\n')}
</svg>`;
}

export function buildSvgBlob(doc) {
  return new Blob([buildSvg(doc)], { type: 'image/svg+xml' });
}
