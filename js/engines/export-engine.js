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

// The same rule the video export follows, applied to every image format: a file that holds nothing is
// not an export. Reads the pixels rather than trusting that a blob came back — a blank canvas encodes
// into a perfectly valid PNG.
// Is there anything in this document besides its background? The old check counted the background
// as content, so every export of an empty document looked successful. This renders the layers with
// no background at all and looks for a single pixel that is not transparent.
export function documentIsBlank(doc) {
  try {
    const probe = makeCanvas(Math.max(1, Math.min(320, Math.round(doc.width))), Math.max(1, Math.min(320, Math.round(doc.height))));
    const ctx = probe.getContext('2d');
    renderDocument({ ...doc, background: 'transparent', backgroundColor: 'transparent' }, ctx, { scale: probe.width / Math.max(1, doc.width) });
    return !canvasHasContent(probe, { transparent: true });
  } catch {
    return false; // never block an export because the probe failed
  }
}

// "It exported" and "you can see it" are different claims. White text on a transparent canvas,
// exported onto a white page, is a perfectly valid file with nothing visible in it — and the app
// used to say "exported" with no hint. This measures the content colour against the background that
// will actually be painted and reports a risk; it warns, it never blocks.
const _lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const _hex = (v, fallback) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(v || '').trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
// The colour the export will really put behind the artwork.
export function effectiveExportBackground(doc) {
  if (doc.background === 'color') return _hex(doc.backgroundColor, [255, 255, 255]);
  if (doc.background === 'gradient') {
    const stops = (doc.gradient && (doc.gradient.stops || doc.gradient.colors)) || [];
    const rgb = stops.map((s) => _hex(s && (s.color || s), null)).filter(Boolean);
    if (rgb.length) {
      const n = rgb.length;
      return [0, 1, 2].map((i) => Math.round(rgb.reduce((a, c) => a + c[i], 0) / n));
    }
  }
  return [255, 255, 255];
}
export function exportContrastRisk(doc, { transparent = false } = {}) {
  try {
    if (transparent) return { risk: false, reason: 'keepsTransparency', fraction: 0 };
    const bg = effectiveExportBackground(doc);
    const bgL = _lum(bg[0], bg[1], bg[2]);
    const w = Math.max(1, Math.min(240, Math.round(doc.width)));
    const h = Math.max(1, Math.min(240, Math.round(doc.height)));
    const probe = makeCanvas(w, h);
    const ctx = probe.getContext('2d');
    renderDocument({ ...doc, background: 'transparent', backgroundColor: 'transparent' }, ctx, { scale: w / Math.max(1, doc.width) });
    const data = ctx.getImageData(0, 0, w, h).data;
    let seen = 0;
    let same = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a <= 8) continue;
      seen += 1;
      const k = a / 255;
      const l = _lum(data[i] * k + bg[0] * (1 - k), data[i + 1] * k + bg[1] * (1 - k), data[i + 2] * k + bg[2] * (1 - k));
      if (Math.abs(l - bgL) < 25.5) same += 1;
    }
    if (!seen) return { risk: false, reason: 'noContent', fraction: 0 };
    const fraction = same / seen;
    return { risk: fraction >= 0.85, fraction: Math.round(fraction * 1000) / 1000, background: bg, sampled: seen };
  } catch {
    return { risk: false, reason: 'probeFailed', fraction: 0 }; // never warn on a failed probe
  }
}

export function canvasHasContent(canvas, { transparent = false } = {}) {
  try {
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    if (!width || !height) return false;
    const data = ctx.getImageData(0, 0, width, height).data;
    const step = Math.max(4, Math.floor((width * height) / 20000) * 4);
    for (let i = 0; i < data.length; i += step) {
      const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
      if (transparent) { if (a > 8) return true; }
      else if (a > 8 && (r > 6 || g > 6 || b > 6)) return true;
    }
    return false;
  } catch { return true; }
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
  const base = String(name || 'pixexls').replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 60) || 'pixexls';
  return `${base}.${ext}`;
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
  const hasContent = canvasHasContent(canvas, { transparent: !!transparent && !isJpg });
  if (!hasContent) return { ok: false, reason: 'emptyRender', canvas, blob: null, fileName: '' };
  return {
    ok: true,
    hasContent,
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

export async function exportPsd(doc) {
  const { buildPsd } = await import('./psd-writer.js');
  const blob = await buildPsd(doc);
  return { blob, fileName: safeFileName(doc.name, 'psd') };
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

export async function exportPdf(doc, quality = 0.92, { marks = false, allPages = false, pageRange = '', watermark = null } = {}) {
  const { buildPdf } = await import('./pdf-writer.js');
  const blob = await buildPdf(doc, quality, { marks, allPages, pageRange, watermark });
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
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  // A download started from code after an await is an "automatic" download to Chrome, and the second
  // one in the same page can be blocked silently — the user sees "exported" and finds no file. So
  // every export also leaves a link the person can press: that click is a real gesture, and it can
  // ask for a save location through the File System Access API when the browser has it.
  offerSaveLink(blob, fileName);
}

// The bar is one line, replaces itself, and goes away on its own after a minute.
export function offerSaveLink(blob, fileName) {
  try {
    if (typeof document === 'undefined' || !document.body) return null;
    document.getElementById('save-again')?.remove();
    const url = URL.createObjectURL(blob);
    const bar = document.createElement('div');
    bar.id = 'save-again';
    const ar = (document.documentElement.lang || 'ar') !== 'en';
    bar.innerHTML = `<span class="sa-txt">${ar ? 'لو الملف مش على جهازك:' : 'File not on your device?'}</span>
      <a class="sa-link" id="save-again-link" href="${url}" download="${String(fileName).replace(/[&<>"]/g, '')}">${ar ? 'احفظ الملف' : 'Save the file'}</a>
      <a class="sa-open" id="save-again-open" href="${url}" target="_blank" rel="noopener">${ar ? 'افتحه' : 'Open'}</a>
      <button class="sa-x" id="save-again-close" aria-label="${ar ? 'إغلاق' : 'Close'}">✕</button>`;
    document.body.appendChild(bar);
    // Same rule as the toast: never park on top of the phone panel's controls.
    try {
      const panel = document.getElementById('mobile-editor-panel');
      if (panel && panel.offsetParent !== null) {
        const pr = panel.getBoundingClientRect();
        if (pr.height > 0) bar.style.bottom = `${Math.max(12, Math.round(window.innerHeight - pr.top + 8))}px`;
      }
    } catch { /* keep the default position */ }
    const drop = () => { bar.remove(); URL.revokeObjectURL(url); };
    bar.querySelector('#save-again-close').addEventListener('click', drop);
    bar.querySelector('#save-again-link').addEventListener('click', async (e) => {
      // A real click can ask for a place to save; the plain download attribute is the fallback.
      if (typeof window.showSaveFilePicker === 'function') {
        e.preventDefault();
        try {
          const handle = await window.showSaveFilePicker({ suggestedName: fileName });
          const w = await handle.createWritable();
          await w.write(blob);
          await w.close();
          drop();
          return;
        } catch { /* cancelled or refused: fall through to the anchor */ }
        const a = document.createElement('a');
        a.href = url; a.download = fileName;
        document.body.appendChild(a); a.click(); a.remove();
      }
    });
    setTimeout(drop, 60000);
    return bar;
  } catch { return null; }
}

export function thumbnail(doc, max = 96) {
  const ratio = Math.min(max / doc.width, max / doc.height);
  const canvas = makeCanvas(Math.max(1, Math.round(doc.width * ratio)), Math.max(1, Math.round(doc.height * ratio)));
  renderDocument(doc, canvas.getContext('2d'), { scale: ratio });
  return canvas.toDataURL('image/png');
}
