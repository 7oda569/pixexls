// PDF writer — a real, printable single-page PDF with the flattened artwork embedded as JPEG.
import { flatten } from './export-engine.js';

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

export async function buildPdf(doc, quality = 0.92) {
  const canvas = flatten(doc, { opaque: true, scale: RENDER_SCALE });
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const jpeg = base64ToBytes(dataUrl.split(',')[1]);
  // Page geometry is in points; the embedded image is in its own pixels. Mixing the two
  // up makes viewers stretch the image against a wrong /Width, so both are kept apart.
  const w = Math.round(doc.width * PX_TO_PT * 100) / 100;
  const h = Math.round(doc.height * PX_TO_PT * 100) / 100;
  const pxW = Math.round(doc.width * RENDER_SCALE);
  const pxH = Math.round(doc.height * RENDER_SCALE);
  const content = `q\n${w} 0 0 ${h} 0 0 cm\n/Im0 Do\nQ\n`;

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
  push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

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
