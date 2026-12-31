// PDF writer — a real, printable PDF: one page per document page, the flattened artwork embedded as
// JPEG, optional bleed and crop marks. Everything here is hand-built PDF, no library.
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

// One page of the PDF: the artwork JPEG plus the geometry it needs. An optional signature is drawn
// onto the page canvas before the JPEG is taken, so it prints as part of the page.
async function renderPage(doc, quality, marks, signature = null, watermark = null, cmyk = false) {
  const b = doc.bleed || { top: 0, right: 0, bottom: 0, left: 0 };
  const bleedPx = Math.max(0, Number(b.top) || 0, Number(b.right) || 0, Number(b.bottom) || 0, Number(b.left) || 0);
  const hasBleed = bleedPx > 0;
  const canvas = hasBleed
    ? flattenWithBleed(doc, { scale: RENDER_SCALE, opaque: true })
    : flatten(doc, { opaque: true, scale: RENDER_SCALE });
  if (signature && signature.dataUrl) {
    const { stampSignature } = await import('./signature-engine.js');
    await stampSignature(canvas, signature, {
      corner: signature.corner,
      ratio: signature.ratio,
      name: signature.name,
      date: signature.date,
      x: signature.x,
      y: signature.y
    });
  }
  if (watermark) {
    const { drawWatermark } = await import('./watermark-engine.js');
    drawWatermark(canvas, watermark);
  }
  // Print shops want CMYK, and a JPEG inside the PDF is always RGB. The pixels are converted here and
  // written raw (Flate), so the file really is DeviceCMYK. The conversion is the standard arithmetic
  // one — it is not a press profile, and the panel says so.
  let jpeg = null;
  let cmykData = null;
  if (cmyk) {
    cmykData = await rgbCanvasToCmyk(canvas);
  } else {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    jpeg = base64ToBytes(dataUrl.split(',')[1]);
  }
  const artW = Math.round((doc.width + (hasBleed ? 2 * bleedPx : 0)) * PX_TO_PT * 100) / 100;
  const artH = Math.round((doc.height + (hasBleed ? 2 * bleedPx : 0)) * PX_TO_PT * 100) / 100;
  const bleedPt = Math.round(bleedPx * PX_TO_PT * 100) / 100;
  const margin = marks ? Math.max(bleedPt, MARKS_MARGIN) : bleedPt;
  const w = Math.round((artW + 2 * margin) * 100) / 100;
  const h = Math.round((artH + 2 * margin) * 100) / 100;
  const trim = [margin, margin, margin + artW, margin + artH].map((v) => Math.round(v * 100) / 100);
  const pxW = Math.round((doc.width + (hasBleed ? 2 * bleedPx : 0)) * RENDER_SCALE);
  const pxH = Math.round((doc.height + (hasBleed ? 2 * bleedPx : 0)) * RENDER_SCALE);
  const content = `q\n${artW} 0 0 ${artH} ${margin.toFixed(2)} ${margin.toFixed(2)} cm\n/Im0 Do\nQ\n${marks ? trimMarkOps(trim[0], trim[1], trim[2], trim[3]) : ''}`;
  return { jpeg, cmykData, w, h, trim, pxW, pxH, content };
}

// RGB → CMYK, the arithmetic conversion every simple tool uses: K is the darkest of the three, and the
// remaining ink is what is left after removing it. Documented as "not a press profile" on purpose.
export async function rgbCanvasToCmyk(canvas) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const out = new Uint8Array(width * height * 4);
  for (let i = 0, o = 0; i < rgba.length; i += 4, o += 4) {
    const r = rgba[i] / 255, g = rgba[i + 1] / 255, b = rgba[i + 2] / 255;
    const k = 1 - Math.max(r, g, b);
    if (k >= 0.9999) { out[o] = 0; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = 255; continue; }
    const d = 1 - k;
    out[o] = Math.round(((1 - r - k) / d) * 255);
    out[o + 1] = Math.round(((1 - g - k) / d) * 255);
    out[o + 2] = Math.round(((1 - b - k) / d) * 255);
    out[o + 3] = Math.round(k * 255);
  }
  return out;
}

async function flate(bytes) {
  if (typeof CompressionStream !== 'function') return bytes; // stored, still valid PDF
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// A printed range like "2-3", "1,4" or "2-" — people print a few pages, not always the whole book.
// Anything unreadable returns null so the caller keeps its normal behaviour instead of guessing.
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

// Arabic-Indic digits are what an Arabic keyboard produces, so they read as numbers here too.
export function normalDigits(value) {
  return String(value == null ? '' : value).replace(/[٠-٩۰-۹]/g, (d) => {
    const i = ARABIC_DIGITS.indexOf(d);
    return i >= 0 ? String(i) : String(Number(d) % 10);
  });
}

export function parsePageRange(spec, count) {
  const text = normalDigits(spec).trim();
  if (!text || !Number.isFinite(count) || count < 1) return null;
  const picked = new Set();
  for (const part of text.split(/[,،\s]+/).filter(Boolean)) {
    const m = /^(\d+)?\s*(?:-|–|to|لـ|الى|إلى)\s*(\d+)?$/.exec(part);
    if (!m) {
      const single = /^(\d+)$/.exec(part);
      if (!single) return null;
      const n = Number(single[1]);
      if (n >= 1 && n <= count) picked.add(n - 1);
      continue;
    }
    const from = m[1] ? Number(m[1]) : 1;
    const to = m[2] ? Number(m[2]) : count;
    if (!(from >= 1) || from > to) return null;
    for (let n = from; n <= Math.min(to, count); n += 1) picked.add(n - 1);
  }
  const out = [...picked].sort((a, b) => a - b);
  return out.length ? out : null;
}

// Every page of the document, in order, each rendered on its own layers.
export function docPages(doc, allPages) {
  const pages = Array.isArray(doc.pages) && doc.pages.length ? doc.pages : null;
  if (!allPages || !pages || pages.length < 2) return [doc];
  return pages.map((page, i) => ({
    ...doc,
    layers: i === (doc.activePage || 0) ? doc.layers : (page.layers || []),
    groups: i === (doc.activePage || 0) ? doc.groups : (page.groups || []),
    pageName: page.name || `صفحة ${i + 1}`
  }));
}

export async function buildPdf(doc, quality = 0.92, { marks = false, allPages = false, signature = null, pageRange = '', watermark = null, cmyk = false } = {}) {
  const everyPage = docPages(doc, true);
  const wanted = parsePageRange(pageRange, everyPage.length);
  const pages = wanted ? wanted.map((i) => everyPage[i]) : docPages(doc, allPages);
  const rendered = [];
  // A signature can go on every page, or only on the first or the last — the three cases people
  // actually sign. The page index decides, so the artwork itself stays untouched.
  const onPage = (index) => {
    if (!signature) return null;
    const where = signature.pages || 'all';
    if (where === 'first') return index === 0 ? signature : null;
    if (where === 'last') return index === pages.length - 1 ? signature : null;
    return signature;
  };
  for (let i = 0; i < pages.length; i += 1) rendered.push(await renderPage(pages[i], quality, marks, onPage(i), watermark, cmyk));

  // Object layout: 1 catalog, 2 pages tree, then three objects per page (page, image, content).
  const pageObjId = (i) => 3 + i * 3;
  const imageObjId = (i) => 4 + i * 3;
  const contentObjId = (i) => 5 + i * 3;
  // The CMYK planes are compressed before the object loop: the loop writes bytes in order and cannot
  // await inside itself.
  for (const page of rendered) {
    if (page.cmykData) page.packedCmyk = await flate(page.cmykData);
  }
  const total = 2 + rendered.length * 3;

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
  push(`<< /Type /Pages /Kids [${rendered.map((_, i) => `${pageObjId(i)} 0 R`).join(' ')}] /Count ${rendered.length} >>\nendobj\n`);

  rendered.forEach((page, i) => {
    startObject(pageObjId(i));
    push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.w} ${page.h}] /TrimBox [${page.trim.join(' ')}] /BleedBox [${page.trim.join(' ')}] /Resources << /XObject << /Im0 ${imageObjId(i)} 0 R >> >> /Contents ${contentObjId(i)} 0 R >>\nendobj\n`);

    startObject(imageObjId(i));
    if (page.cmykData) {
      const packed = page.packedCmyk || page.cmykData;
      const filter = packed.length === page.cmykData.length ? '' : ' /Filter /FlateDecode';
      push(`<< /Type /XObject /Subtype /Image /Width ${page.pxW} /Height ${page.pxH} /ColorSpace /DeviceCMYK /BitsPerComponent 8${filter} /Length ${packed.length} >>\nstream\n`);
      push(packed);
      push('\nendstream\nendobj\n');
    } else {
      push(`<< /Type /XObject /Subtype /Image /Width ${page.pxW} /Height ${page.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`);
      push(page.jpeg);
      push('\nendstream\nendobj\n');
    }

    startObject(contentObjId(i));
    push(`<< /Length ${page.content.length} >>\nstream\n${page.content}endstream\nendobj\n`);
  });

  const xrefStart = length;
  let xref = `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= total; id += 1) {
    xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  push(xref);
  push(`trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return new Blob([out], { type: 'application/pdf' });
}

// The vector-text export reuses the exact same page rendering, so the background matches.
export { renderPage };
