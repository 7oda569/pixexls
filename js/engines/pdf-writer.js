// PDF writer — a real, printable single-page PDF with the flattened artwork embedded as JPEG.
import { flatten, flattenWithBleed } from './export-engine.js';

function toBytes(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) out[i] = str.charCodeAt(i) & 0xff;
  return out;
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

// A document pixel is treated as a CSS pixel (96 dpi), so the page comes out at a sane
// physical size instead of one point per pixel, and the artwork is rendered at 2× so the
// embedded image lands around 192 dpi — sharp on paper, still a small file.
const RENDER_SCALE = 2;
const PX_TO_PT = 72 / 96;
// Trim marks: 3 mm off the trim line and 5 mm long — the usual print-shop numbers, in points.
// The paper needs offset + length + a hair of clearance, or the marks would land on the artwork.
const MM_TO_PT = 72 / 25.4;
const MARK_OFFSET = 3 * MM_TO_PT;
const MARK_LENGTH = 5 * MM_TO_PT;
const MARKS_MARGIN = MARK_OFFSET + MARK_LENGTH + 2;

function trimMarkOps(tx0, ty0, tx1, ty1) {
  const line = (x1, y1, x2, y2) => `${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l `;
  const o = MARK_OFFSET, l = MARK_LENGTH;
  let ops = '0 0 0 RG 0.25 w\n';
  ops += line(tx0 - o - l, ty1, tx0 - o, ty1);   // top-left, horizontal
  ops += line(tx0, ty1 + o, tx0, ty1 + o + l);   // top-left, vertical
  ops += line(tx1 + o, ty1, tx1 + o + l, ty1);   // top-right
  ops += line(tx1, ty1 + o, tx1, ty1 + o + l);
  ops += line(tx0 - o - l, ty0, tx0 - o, ty0);   // bottom-left
  ops += line(tx0, ty0 - o - l, tx0, ty0 - o);
  ops += line(tx1 + o, ty0, tx1 + o + l, ty0);   // bottom-right
  ops += line(tx1, ty0 - o - l, tx1, ty0 - o);
  return `${ops}S\n`;
}

export async function buildPdf(doc, quality = 0.92, { marks = false } = {}) {
  const b = doc.bleed || { top: 0, right: 0, bottom: 0, left: 0 };
  const bleedPx = Math.max(0, Number(b.top) || 0, Number(b.right) || 0, Number(b.bottom) || 0, Number(b.left) || 0);
  const hasBleed = bleedPx > 0;
  const canvas = hasBleed
    ? flattenWithBleed(doc, { scale: RENDER_SCALE, opaque: true })
    : flatten(doc, { opaque: true, scale: RENDER_SCALE });
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const jpeg = base64ToBytes(dataUrl.split(',')[1]);
  // Page geometry is in points; the embedded image is in its own pixels. Mixing the two
  // up makes viewers stretch the image against a wrong /Width, so both are kept apart.
  const artW = Math.round((doc.width + (hasBleed ? 2 * bleedPx : 0)) * PX_TO_PT * 100) / 100;
  const artH = Math.round((doc.height + (hasBleed ? 2 * bleedPx : 0)) * PX_TO_PT * 100) / 100;
  // Crop marks need paper outside the trim line: the bleed band if there is one, otherwise a
  // fixed 10 mm margin so the marks never land on the artwork.
  const bleedPt = Math.round(bleedPx * PX_TO_PT * 100) / 100;
  const margin = marks ? Math.max(bleedPt, MARKS_MARGIN) : bleedPt;
  const w = Math.round((artW + 2 * margin) * 100) / 100;
  const h = Math.round((artH + 2 * margin) * 100) / 100;
  const trim = [margin, margin, margin + artW, margin + artH].map((v) => Math.round(v * 100) / 100);
  const pxW = Math.round((doc.width + (hasBleed ? 2 * bleedPx : 0)) * RENDER_SCALE);
  const pxH = Math.round((doc.height + (hasBleed ? 2 * bleedPx : 0)) * RENDER_SCALE);
  const content = `q\n${artW} 0 0 ${artH} ${margin.toFixed(2)} ${margin.toFixed(2)} cm\n/Im0 Do\nQ\n${marks ? trimMarkOps(trim[0], trim[1], trim[2], trim[3]) : ''}`;

  const chunks = [];
  const offsets = [];
  let length = 0;
  const push = (data) => {
    const bytes = typeof data === 'string' ? toBytes(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const startObject = (id) => { offsets[id] = length; push(`${id} 0 obj\n`); };

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  startObject(1);
  push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  startObject(2);
  push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  startObject(3);
  push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /TrimBox [${trim.join(' ')}] /BleedBox [${trim.join(' ')}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

  startObject(4);
  push(`<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  push(jpeg);
  push('\nendstream\nendobj\n');

  startObject(5);
  push(`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);

  const xrefStart = length;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let id = 1; id <= 5; id += 1) {
    xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  push(xref);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return new Blob([out], { type: 'application/pdf' });
}
