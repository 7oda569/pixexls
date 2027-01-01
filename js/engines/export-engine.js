// Export Engine — flatten the document and produce PNG/JPG files (req. 33/34).
import { makeCanvas } from './canvas-factory.js';
import { renderDocument } from './render-engine.js';
import { modelDoc, validateDocument } from './document-engine.js';

export function flatten(doc, { opaque = false, scale = 1 } = {}) {
  const k = Math.max(0.1, Math.min(4, Number(scale) || 1));
  const canvas = makeCanvas(Math.round(doc.width * k), Math.round(doc.height * k));
  const ctx = canvas.getContext('2d');
  // renderDocument resets the transform and clears the canvas, so the scale goes
  // in as an option and any background fill happens after the layers render.
  if (!opaque || doc.background === 'gradient' || doc.background === 'color') {
    renderDocument(doc, ctx, { scale: k });
    return canvas;
  }
  const scratch = makeCanvas(canvas.width, canvas.height);
  renderDocument({ ...doc, background: 'transparent' }, scratch.getContext('2d'), { scale: k });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(scratch, 0, 0);
  return canvas;
}

// Is there anything in this document besides the paper? The store asked for this and the function did
// not exist, so the import threw, a bare catch swallowed it, and the "the export came out empty"
// warning never fired once — an empty design exported with a plain success message. It renders the
// layers at a small scale with no background and looks for one visible pixel: exact for "nothing was
// drawn", cheap enough to run on every export.
export function documentIsBlank(doc) {
  try {
    const w = Math.max(16, Math.min(96, Math.round((doc?.width || 1) / 6) || 64));
    const k = w / Math.max(1, doc?.width || 1);
    const h = Math.max(16, Math.round((doc?.height || 1) * k));
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    renderDocument({ ...doc, background: 'transparent' }, ctx, { scale: k });
    const d = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 8) return false;
    return true;
  } catch {
    // If it cannot be measured, say nothing rather than warn about a design that may be fine.
    return false;
  }
}

// Will this export actually show anything? The store asked for this too, and like documentIsBlank it did
// not exist, so a bare catch hid it and the "it will not show" warning never fired. It renders the layers
// at a small scale with no background, averages the colour of the pixels that were drawn, and compares
// that with the paper colour the export will have. Close colours mean the design is there but invisible.
export function exportContrastRisk(doc, { transparent = false } = {}) {
  try {
    if (transparent) return { risk: false, fraction: 0 };
    const w = Math.max(16, Math.min(96, Math.round((doc?.width || 1) / 6) || 64));
    const k = w / Math.max(1, doc?.width || 1);
    const h = Math.max(16, Math.round((doc?.height || 1) * k));
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    renderDocument({ ...doc, background: 'transparent' }, ctx, { scale: k });
    const d = ctx.getImageData(0, 0, w, h).data;
    const lum = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    let n = 0; let sum = 0; let close = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 24) continue;
      n += 1;
      sum += lum(d[i], d[i + 1], d[i + 2]);
    }
    if (!n) return { risk: false, fraction: 0 };
    const paper = doc?.background === 'color' ? String(doc.backgroundColor || '#ffffff') : '#ffffff';
    const m = /^#?([0-9a-f]{6})$/i.exec(paper.trim());
    const paperLum = m
      ? lum(parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16))
      : 1;
    // Per-pixel, not just the average: half dark and half light would average to "fine" while half the
    // design is invisible. The fraction is what the message can talk about.
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 24) continue;
      if (Math.abs(lum(d[i], d[i + 1], d[i + 2]) - paperLum) < 0.12) close += 1;
    }
    const fraction = close / n;
    return { risk: fraction > 0.5, fraction };
  } catch {
    return { risk: false, fraction: 0 };
  }
}

export function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    if (canvas.toBlob) {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode failed'))), type, quality);
    } else {
      try {
        const dataUrl = canvas.toDataURL(type, quality);
        const bin = atob(dataUrl.split(',')[1]);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        resolve(new Blob([bytes], { type }));
      } catch (err) { reject(err); }
    }
  });
}

export function safeFileName(name, ext) {
  // A file name has to survive three things a project name does not: characters the filesystem
  // refuses, a leading or trailing dot (Windows drops it, and "." / ".." are dangerous), and a cut in
  // the middle of an emoji — slicing UTF-16 units can split a surrogate pair and leave a broken name.
  let base = String(name || '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')   // control characters and newlines
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '') // invisible marks: a name you cannot read
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');
  if (!base || base === '.' || base === '..') base = 'pixexls';
  // Cut by code points, not by UTF-16 units, so an emoji is never sliced in half.
  const chars = Array.from(base);
  if (chars.length > 60) base = chars.slice(0, 60).join('').replace(/[.\s]+$/g, '');
  return `${base || 'pixexls'}.${ext}`;
}

// Bleed: the artwork stays exactly where it is and the canvas grows around it, filled with the
// document background. What sits in the bleed is whatever the design already had there.
export function flattenWithBleed(doc, { scale = 1, opaque = false } = {}) {
  const b = doc.bleed || { top: 0, right: 0, bottom: 0, left: 0 };
  const pad = [b.top, b.right, b.bottom, b.left].some((v) => v > 0);
  if (!pad) return flatten(doc, { scale, opaque });
  const k = Math.max(0.1, Math.min(4, Number(scale) || 1));
  const art = flatten(doc, { scale: k, opaque: true });
  const canvas = makeCanvas(Math.round((doc.width + b.left + b.right) * k), Math.round((doc.height + b.top + b.bottom) * k));
  const ctx = canvas.getContext('2d');
  if (doc.background === 'color') { ctx.fillStyle = doc.backgroundColor; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(art, Math.round(b.left * k), Math.round(b.top * k));
  return canvas;
}

export async function exportImage(doc, format = 'png', quality = 0.92, { scale = 1, transparent = false, bleed = false, watermark = null } = {}) {
  const isJpg = format === 'jpg' || format === 'jpeg';
  const isWebp = format === 'webp';
  // JPEG has no alpha channel, so it is always flattened onto a background.
  const canvas = bleed ? flattenWithBleed(doc, { scale, opaque: isJpg || !transparent }) : flatten(doc, { opaque: isJpg || !transparent, scale });
  if (watermark) {
    const { drawWatermark } = await import('./watermark-engine.js');
    drawWatermark(canvas, watermark);
  }
  const type = isJpg ? 'image/jpeg' : isWebp ? 'image/webp' : 'image/png';
  // The encoder runs in a worker when the browser can: WebP takes ~6x a PNG at the same size,
  // and that cost used to be paid by the page, which froze while it worked.
  const { encodeOffThread } = await import('./encode-offthread.js');
  let blob = null;
  try {
    const off = await encodeOffThread(canvas, type, (isJpg || isWebp) ? quality : undefined);
    if (off && off.blob) blob = off.blob;
  } catch { blob = null; }
  if (!blob) blob = await canvasToBlob(canvas, type, (isJpg || isWebp) ? quality : undefined);
  // A browser without a WebP encoder quietly hands back a PNG: say so instead of shipping a file
  // with the wrong name.
  const fellBack = isWebp && blob.type !== 'image/webp';
  return {
    blob,
    fileName: safeFileName(doc.name, fellBack ? 'png' : (isJpg ? 'jpg' : isWebp ? 'webp' : 'png')),
    canvas,
    fellBack
  };
}

// Every page as its own image, packed in one ZIP — the "give me all the pages as files" export.
export async function exportPagesZip(doc, quality = 0.92, { format = 'png', scale = 1, transparent = false, bleed = false, pageRange = '', watermark = null, includePdf = false } = {}) {
  const { createZip } = await import('./zip-writer.js');
  const { docPages, parsePageRange } = await import('./pdf-writer.js');
  const all = docPages(doc, true);
  // The page range means the same thing here as in the PDF export: the numbers in the file
  // names stay the real page numbers, so "02-…" is always page 2.
  const wanted = parsePageRange(pageRange, all.length);
  const picked = (wanted || all.map((_, i) => i)).map((i) => ({ page: all[i], index: i }));
  const ext = format === 'jpg' || format === 'jpeg' ? 'jpg' : 'png';
  const files = [];
  for (const { page, index } of picked) {
    const one = await exportImage(page, format, quality, { scale, transparent, bleed, watermark });
    const bytes = new Uint8Array(await one.blob.arrayBuffer());
    const label = String(page.pageName || `page-${index + 1}`).replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 40) || `page-${index + 1}`;
    files.push({ name: `${String(index + 1).padStart(2, '0')}-${label}.${ext}`, bytes });
  }
  if (includePdf) {
    // One archive the printer can use as-is: the images plus a print-ready PDF of the same pages.
    const { buildPdf } = await import('./pdf-writer.js');
    const pdf = await buildPdf(doc, 0.92, { marks: false, allPages: true, pageRange, watermark });
    files.push({ name: `${safeFileName(doc.name, 'pdf')}`, bytes: new Uint8Array(await pdf.arrayBuffer()) });
  }
  const blob = createZip(files);
  return { blob, fileName: safeFileName(doc.name, 'zip'), count: files.filter((f) => !f.name.endsWith('.pdf')).length, names: files.map((f) => f.name) };
}

export async function exportPsd(doc, { compressed = false } = {}) {
  const { buildPsd } = await import('./psd-writer.js');
  const blob = await buildPsd(doc, { compressed });
  return { blob, fileName: safeFileName(doc.name, compressed ? 'compressed.psd' : 'psd'), compressed };
}

export async function exportSvg(doc) {
  const { buildSvgBlob } = await import('./svg-writer.js');
  const blob = buildSvgBlob(doc);
  return { blob, fileName: safeFileName(doc.name, 'svg') };
}

// A PDF whose text is real text: HarfBuzz shapes every visible text layer, the font is embedded,
// and the artwork underneath stays exactly the page render it always was.
export async function exportVectorPdf(doc, quality = 0.92, { allPages = true, pageRange = '', marks = false, watermark = null } = {}) {
  const { docPages, parsePageRange, renderPage } = await import('./pdf-writer.js');
  const { buildTextPdf } = await import('./pdf-text.js');
  const every = docPages(doc, true);
  const wanted = parsePageRange(pageRange, every.length);
  const pages = wanted ? wanted.map((i) => every[i]) : docPages(doc, allPages);
  const built = [];
  for (const page of pages) {
    // Text layers are drawn as vector text below, so the background render must not paint them
    // too — otherwise every word appears twice, once raster and once vector.
    const textLayers = (page.layers || []).filter((l) => l.type === 'text' && l.visible !== false);
    for (const l of textLayers) l.visible = false;
    let rendered;
    try {
      rendered = await renderPage(page, quality, marks, null, watermark);
    } finally {
      for (const l of textLayers) l.visible = true;
    }
    // Layer coordinates are document pixels; the PDF page is in points. One scale factor and the
    // flip in buildTextPdf keep the text exactly over the artwork it belongs to.
    const scale = rendered.w / Math.max(1, page.width || rendered.pxW || 1);
    const runs = [];
    for (const layer of page.layers || []) {
      if (layer.visible === false || layer.type !== 'text' || !String(layer.text || '').trim()) continue;
      const size = Number(layer.size) || 72;
      const lineHeight = (Number(layer.lineHeight) || 1.35) * size;
      const lines = String(layer.text).split('\n');
      const hex = String(layer.color || '#ffffff').replace('#', '');
      const color = hex.length === 6
        ? [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        : [0, 0, 0];
      lines.forEach((line, i) => {
        if (!line.trim()) return;
        runs.push({
          text: line,
          x: layer.x * scale,
          y: (layer.y + size * 0.92 + lineHeight * i) * scale,
          size: size * scale,
          color,
          align: layer.align || 'center',
          boxW: layer.w * scale
        });
      });
    }
    built.push({
      width: rendered.w,
      height: rendered.h,
      background: { jpeg: rendered.jpeg, pxW: rendered.pxW, pxH: rendered.pxH },
      runs
    });
  }
  const bytes = await buildTextPdf(built);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  return { blob, fileName: safeFileName(doc.name, 'pdf'), pages: built.length, runs: built.reduce((n, p) => n + p.runs.length, 0) };
}

export async function exportPdf(doc, quality = 0.92, { marks = false, allPages = false, pageRange = '', watermark = null, cmyk = false } = {}) {
  const { buildPdf } = await import('./pdf-writer.js');
  const blob = await buildPdf(doc, quality, { marks, allPages, pageRange, watermark, cmyk });
  return { blob, fileName: safeFileName(doc.name, 'pdf') };
}

// The whole project as a portable JSON file — the backup you can move between devices.
export function projectFileBlob(doc) {
  const payload = {
    app: 'pixexls',
    kind: 'project',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    document: modelDoc(doc)
  };
  return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

export function exportProject(doc) {
  const safe = String(doc.name || 'project').replace(/[^\w\u0600-\u06FF-]+/g, '-').slice(0, 40) || 'project';
  downloadBlob(projectFileBlob(doc), `${safe}.pixexls.json`);
  return true;
}

// Reads a project file back. Throws a readable error for anything that is not one.
export function parseProjectFile(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('notJson'); }
  if (!raw || typeof raw !== 'object') throw new Error('notProject');
  // Two shapes are a project: the wrapped export ({app, document}) and a bare document (what a hand
  // edit or an older tool produces). A bare one still goes through the migrations on the way in.
  if (raw.app === 'pixexls' && raw.document) return validateDocument(raw.document);
  if (Array.isArray(raw.layers) && Number(raw.width) > 0 && Number(raw.height) > 0) return validateDocument(raw);
  throw new Error('notProject');
}

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function thumbnail(doc, max = 96) {
  const ratio = Math.min(max / doc.width, max / doc.height);
  const canvas = makeCanvas(Math.max(1, Math.round(doc.width * ratio)), Math.max(1, Math.round(doc.height * ratio)));
  renderDocument(doc, canvas.getContext('2d'), { scale: ratio });
  return canvas.toDataURL('image/png');
}
