// Opening someone else's PDF — the flat way, said out loud.
// A PDF from a client, a print shop or a scanner almost always carries one image per page (DCTDecode
// JPEG, or raw/Flate RGB or CMYK planes). That image is what a designer needs to work on top of, and it
// can be pulled out without any library: no pdf.js, no 2.5 MB, no download.
//
// What this does NOT do: a vector PDF (Illustrator, InDesign) has no page image, and reading its paths,
// text and fonts needs a real interpreter. Those files are refused with a reason instead of opening as
// a blank page.

const latin1 = (bytes) => {
  let out = '';
  const CHUNK = 8192;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return out;
};

const ascii = (bytes) => new TextDecoder('latin1').decode(bytes);

// Every `<< dict >> stream ... endstream` in the file, with the dict read as text and the bytes kept raw.
function findStreams(bytes) {
  const text = latin1(bytes);
  const out = [];
  let at = 0;
  while (at < text.length) {
    const s = text.indexOf('stream', at);
    if (s < 0) break;
    const dictStart = text.lastIndexOf('<<', s);
    const dict = dictStart >= 0 ? text.slice(dictStart, s) : '';
    let dataStart = s + 6;
    if (text[dataStart] === '\r') dataStart += 1;
    if (text[dataStart] === '\n') dataStart += 1;
    const lenMatch = dict.match(/\/Length\s+(\d+)/);
    let dataEnd = -1;
    if (lenMatch) {
      const declared = Number(lenMatch[1]);
      if (declared > 0 && dataStart + declared <= bytes.length) dataEnd = dataStart + declared;
    }
    if (dataEnd < 0) {
      const e = text.indexOf('endstream', dataStart);
      if (e < 0) break;
      dataEnd = e;
      // The end-of-line before `endstream` is not part of the data.
      if (bytes[dataEnd - 1] === 10) dataEnd -= 1;
      if (bytes[dataEnd - 1] === 13) dataEnd -= 1;
    }
    out.push({ dict, data: bytes.subarray(dataStart, dataEnd) });
    at = text.indexOf('endstream', dataEnd);
    if (at < 0) break;
    at += 9;
  }
  return out;
}

const num = (dict, key) => {
  const m = dict.match(new RegExp(`/${key}\\s+(-?[\\d.]+)`));
  return m ? Number(m[1]) : null;
};
const name = (dict, key) => {
  const m = dict.match(new RegExp(`/${key}\\s*/([A-Za-z0-9#]+)`));
  return m ? m[1] : null;
};

async function inflate(bytes) {
  if (typeof DecompressionStream !== 'function') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

function bytesToDataUrl(bytes, mime) {
  let bin = '';
  const CHUNK = 8192;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  return `data:${mime};base64,${btoa(bin)}`;
}

// Raw samples → canvas. Handles the two colour spaces a page image actually uses, and both bit depths.
function samplesToCanvas(raw, width, height, colorSpace, bpc) {
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(width, height);
  const out = img.data;
  const channels = colorSpace === 'DeviceCMYK' ? 4 : colorSpace === 'DeviceGray' ? 1 : 3;
  const max = bpc === 16 ? 65535 : 255;
  const step = bpc === 16 ? 2 : 1;
  const pixelBytes = channels * step;
  const needed = width * height * pixelBytes;
  if (raw.length < needed) return null;
  for (let i = 0, o = 0; i < width * height; i += 1, o += 4) {
    const base = i * pixelBytes;
    const read = (k) => {
      const at = base + k * step;
      return step === 2 ? (raw[at] << 8 | raw[at + 1]) / max : raw[at] / max;
    };
    if (channels === 4) {
      // PDF DeviceCMYK stores ink coverage directly: 0 = no ink, 1 = full ink (no /Decode array).
      // Screen values come from removing each ink from white, then removing what black already covers.
      const c = read(0), m = read(1), y = read(2), k = read(3);
      out[o] = 255 * (1 - c) * (1 - k);
      out[o + 1] = 255 * (1 - m) * (1 - k);
      out[o + 2] = 255 * (1 - y) * (1 - k);
    } else if (channels === 1) {
      const v = 255 * read(0);
      out[o] = v; out[o + 1] = v; out[o + 2] = v;
    } else {
      out[o] = 255 * read(0); out[o + 1] = 255 * read(1); out[o + 2] = 255 * read(2);
    }
    out[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

/**
 * Pull the page image out of a PDF.
 * @returns {Promise<{ok:true, dataUrl:string, width:number, height:number, pages:number, kind:string}|{ok:false, reason:string, message:string}>}
 */
export async function readPdfPageImage(fileOrBuffer, { maxSide = 4096 } = {}) {
  let bytes;
  if (fileOrBuffer instanceof Uint8Array) bytes = fileOrBuffer;
  else if (fileOrBuffer && typeof fileOrBuffer.arrayBuffer === 'function') bytes = new Uint8Array(await fileOrBuffer.arrayBuffer());
  else return { ok: false, reason: 'noFile', message: 'no file' };
  if (bytes.length < 8 || ascii(bytes.subarray(0, 5)) !== '%PDF-') {
    return { ok: false, reason: 'notPdf', message: 'الملف مش PDF' };
  }
  const streams = findStreams(bytes);
  const images = streams.filter((s) => /\/Subtype\s*\/Image/.test(s.dict));
  if (!images.length) {
    return {
      ok: false,
      reason: 'vectorPdf',
      message: 'الـPDF ده متجه (مفيش صورة صفحة جوّه) — محتاج قارئ متجه، وده مش موجود دلوقتي'
    };
  }
  // The biggest image is the page; small ones are logos, masks or thumbnails.
  const scored = images
    .map((s) => ({ s, w: num(s.dict, 'Width') || 0, h: num(s.dict, 'Height') || 0 }))
    .sort((a, b) => b.w * b.h - a.w * a.h);
  for (const { s } of scored) {
    const filter = name(s.dict, 'Filter');
    const width = num(s.dict, 'Width');
    const height = num(s.dict, 'Height');
    if (!width || !height) continue;
    if (filter === 'DCTDecode' || filter === 'DCT') {
      const url = bytesToDataUrl(s.data, 'image/jpeg');
      const img = await loadImage(url).catch(() => null);
      if (!img) continue;
      const fit = fitWithin(img.naturalWidth, img.naturalHeight, maxSide);
      const dataUrl = fit.scale === 1 ? url : drawScaled(img, fit.width, fit.height);
      return { ok: true, dataUrl, width: fit.width, height: fit.height, pages: countPages(bytes), kind: 'jpeg' };
    }
    if (filter === 'FlateDecode' || filter === null) {
      const raw = filter === 'FlateDecode' ? await inflate(s.data) : s.data;
      if (!raw) continue;
      const colorSpace = name(s.dict, 'ColorSpace') || 'DeviceRGB';
      const bpc = num(s.dict, 'BitsPerComponent') || 8;
      const cv = samplesToCanvas(raw, width, height, colorSpace, bpc);
      if (!cv) continue;
      const fit = fitWithin(width, height, maxSide);
      const dataUrl = fit.scale === 1 ? cv.toDataURL('image/png') : drawScaled(cv, fit.width, fit.height);
      return { ok: true, dataUrl, width: fit.width, height: fit.height, pages: countPages(bytes), kind: `raw-${colorSpace.toLowerCase()}` };
    }
  }
  return { ok: false, reason: 'unsupportedImage', message: 'الصورة جوّه الـPDF بضغط مش مدعوم' };
}

function countPages(bytes) {
  const text = latin1(bytes);
  const m = text.match(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)/);
  if (m) return Number(m[1]) || 1;
  const pages = text.match(/\/Type\s*\/Page[^s]/g);
  return pages ? pages.length : 1;
}

function fitWithin(w, h, maxSide) {
  const longest = Math.max(w, h);
  if (longest <= maxSide) return { width: w, height: h, scale: 1 };
  const scale = maxSide / longest;
  return { width: Math.max(2, Math.round(w * scale)), height: Math.max(2, Math.round(h * scale)), scale };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawScaled(source, width, height) {
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  cv.getContext('2d').drawImage(source, 0, 0, width, height);
  return cv.toDataURL('image/png');
}
