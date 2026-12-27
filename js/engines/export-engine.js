// Export Engine — flatten the document and produce PNG/JPG files (req. 33/34).
import { makeCanvas } from './canvas-factory.js';
import { renderDocument } from './render-engine.js';
import { modelDoc, validateDocument } from './document-engine.js';

export function flatten(doc, { opaque = false } = {}) {
  const canvas = makeCanvas(doc.width, doc.height);
  const ctx = canvas.getContext('2d');
  if (opaque) {
    if (doc.background === 'gradient' || doc.background === 'color') {
      // the document's own background is the opaque base (colour or real gradient)
      renderDocument({ ...doc, layers: [] }, ctx, { scale: 1 });
      const copy = { ...doc, background: 'transparent' };
      renderDocument(copy, ctx, { scale: 1 });
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, doc.width, doc.height);
      const copy = { ...doc, background: 'transparent' };
      renderDocument(copy, ctx, { scale: 1 });
    }
  } else {
    renderDocument(doc, ctx, { scale: 1 });
  }
  return canvas;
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

export async function exportImage(doc, format = 'png', quality = 0.92) {
  const isJpg = format === 'jpg' || format === 'jpeg';
  const canvas = flatten(doc, { opaque: isJpg });
  const type = isJpg ? 'image/jpeg' : 'image/png';
  const blob = await canvasToBlob(canvas, type, isJpg ? quality : undefined);
  return { blob, fileName: safeFileName(doc.name, isJpg ? 'jpg' : 'png'), canvas };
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

export async function exportPdf(doc, quality = 0.92) {
  const { buildPdf } = await import('./pdf-writer.js');
  const blob = await buildPdf(doc, quality);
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
  if (!raw || typeof raw !== 'object' || raw.app !== 'pixexls' || !raw.document) throw new Error('notProject');
  return validateDocument(raw.document);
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
