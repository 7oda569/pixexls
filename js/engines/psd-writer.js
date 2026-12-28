// PSD writer — a real layered Photoshop file (8-bit RGB, RLE-compressed).
// Every layer keeps its name, opacity, blend mode and visibility; pixels are baked
// with the layer's transform, colour adjustments, filters and mask applied.
import { makeCanvas } from './canvas-factory.js';
import { drawLayerClipped } from './clip-engine.js';
import { drawLayer } from './render-engine.js';

const BLEND_KEYS = {
  normal: 'norm', multiply: 'mul ', screen: 'scrn', overlay: 'over',
  darken: 'dark', lighten: 'lite', 'color-dodge': 'div ', 'color-burn': 'idiv',
  'hard-light': 'hLit', 'soft-light': 'sLit', difference: 'diff', exclusion: 'smud'
};

function packBitsRow(bytes) {
  const out = [];
  let i = 0;
  const n = bytes.length;
  while (i < n) {
    // count the run
    let run = 1;
    while (i + run < n && run < 128 && bytes[i + run] === bytes[i]) run += 1;
    if (run >= 2) {
      out.push(257 - run, bytes[i]);
      i += run;
    } else {
      let lit = 1;
      while (i + lit < n && lit < 128) {
        if (i + lit + 1 < n && bytes[i + lit] === bytes[i + lit + 1]) break;
        lit += 1;
      }
      out.push(lit - 1);
      for (let k = 0; k < lit; k += 1) out.push(bytes[i + k]);
      i += lit;
    }
  }
  return out;
}

function rleChannel(plane, width, height) {
  const rowLengths = [];
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    const row = plane.subarray(y * width, (y + 1) * width);
    const packed = packBitsRow(row);
    rowLengths.push(packed.length);
    rows.push(packed);
  }
  const total = 2 + rowLengths.length * 2 + rows.reduce((s, r) => s + r.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  out[o++] = 0; out[o++] = 1; // compression = RLE
  for (const len of rowLengths) { out[o++] = (len >> 8) & 0xff; out[o++] = len & 0xff; }
  for (const r of rows) { out.set(r, o); o += r.length; }
  return out;
}

function pascalName(name) {
  const ascii = String(name || 'Layer').replace(/[^\x20-\x7e]/g, '').trim() || 'Layer';
  const bytes = [];
  const max = 255;
  const str = ascii.slice(0, max);
  bytes.push(str.length);
  for (let i = 0; i < str.length; i += 1) bytes.push(str.charCodeAt(i));
  while ((bytes.length + 1) % 4 !== 0) bytes.push(0);
  return bytes;
}

function unicodeNameBlock(name) {
  const chars = Array.from(String(name || 'Layer'));
  const bytes = [];
  bytes.push(0x38, 0x42, 0x49, 0x4d); // '8BIM'
  bytes.push(0x6c, 0x75, 0x6e, 0x69); // 'luni'
  const len = 4 + chars.length * 2;
  bytes.push((len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff);
  bytes.push(0, 0, 0, chars.length);
  for (const ch of chars) {
    const code = ch.codePointAt(0);
    if (code > 0xffff) {
      const hi = 0xd800 + ((code - 0x10000) >> 10);
      const lo = 0xdc00 + ((code - 0x10000) & 0x3ff);
      bytes.push((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff);
    } else {
      bytes.push((code >> 8) & 0xff, code & 0xff);
    }
  }
  while (bytes.length % 4 !== 0) bytes.push(0);
  return bytes;
}

function u32(value) {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}
function u16(value) {
  return [(value >> 8) & 0xff, value & 0xff];
}

// Render one layer into a document-sized RGBA buffer (transform + colour + filters + mask).
function layerPixels(doc, layer) {
  const canvas = makeCanvas(doc.width, doc.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const copy = { ...layer, visible: true };
  drawLayer(ctx, copy, 1);
  return ctx.getImageData(0, 0, doc.width, doc.height).data;
}

export function buildPsd(doc) {
  const w = doc.width, h = doc.height;
  const layers = doc.layers;
  const chunks = [];
  const push = (arr) => { chunks.push(arr instanceof Uint8Array ? arr : new Uint8Array(arr)); };
  const pushStr = (s) => push(Array.from(s, (c) => c.charCodeAt(0)));

  // --- header ---
  pushStr('8BPS');
  push(u16(1));
  push(new Uint8Array(6));
  push(u16(4));           // channels (RGBA)
  push(u32(h));
  push(u32(w));
  push(u16(8));           // depth
  push(u16(3));           // RGB colour mode

  // --- colour mode data + image resources (empty) ---
  push(u32(0));
  push(u32(0));

  // --- layer and mask information ---
  const layerRecords = [];
  const layerChannels = [];
  for (let i = 0; i < layers.length; i += 1) {
    const layer = layers[i];
    const pixels = layerPixels(doc, layer);
    const planes = [
      { id: -1, plane: new Uint8Array(w * h) },
      { id: 0, plane: new Uint8Array(w * h) },
      { id: 1, plane: new Uint8Array(w * h) },
      { id: 2, plane: new Uint8Array(w * h) }
    ];
    for (let p = 0; p < w * h; p += 1) {
      const o = p * 4;
      planes[0].plane[p] = pixels[o + 3];
      planes[1].plane[p] = pixels[o];
      planes[2].plane[p] = pixels[o + 1];
      planes[3].plane[p] = pixels[o + 2];
    }
    const encoded = planes.map((c) => ({ id: c.id, data: rleChannel(c.plane, w, h) }));

    const rec = [];
    rec.push(...u32(0), ...u32(0), ...u32(h), ...u32(w)); // top,left,bottom,right
    rec.push(...u16(encoded.length));
    for (const c of encoded) {
      rec.push(...u16(c.id & 0xffff));
      rec.push(...u32(c.data.length));
    }
    rec.push(0x38, 0x42, 0x49, 0x4d); // '8BIM'
    const key = BLEND_KEYS[layer.blend] || 'norm';
    rec.push(...Array.from(key, (ch) => ch.charCodeAt(0)));
    rec.push(Math.round(Math.max(0, Math.min(1, layer.opacity ?? 1)) * 255));
    rec.push(0);                                    // clipping
    rec.push(layer.visible === false ? 0x00 : 0x02); // flags: visible
    rec.push(0);                                    // filler
    const nameBytes = pascalName(layer.name);
    const unicode = unicodeNameBlock(layer.name);
    // extra data = mask data + blending ranges + pascal name + 'luni' unicode name
    const extraLen = 4 + 4 + nameBytes.length + unicode.length;
    rec.push(...u32(extraLen));
    rec.push(...u32(0));                            // layer mask data length
    rec.push(...u32(0));                            // blending ranges length
    rec.push(...nameBytes);
    rec.push(...unicode);
    layerRecords.push(rec);
    layerChannels.push(encoded);
  }

  // Layer info: header + records + channel data, written in order without giant spreads.
  const recLen = layerRecords.reduce((sum, rec) => sum + rec.length, 0);
  const chanLen = layerChannels.reduce((sum, enc) => sum + enc.reduce((t, c) => t + c.data.length, 0), 0);
  const layerInfoLen = 2 + recLen + chanLen;
  const layerMaskLen = 4 + layerInfoLen + 4;

  push(u32(layerMaskLen));
  push(u32(layerInfoLen));
  push(u16(layers.length));
  for (const rec of layerRecords) push(rec);
  for (const enc of layerChannels) {
    for (const c of enc) push(c.data);
  }
  push(u32(0)); // global layer mask info length

  // --- merged image data (RLE, 4 channels) ---
  const composite = makeCanvas(w, h);
  const cctx = composite.getContext('2d', { willReadFrequently: true });
  if (doc.background === 'color' || doc.background === 'gradient') {
    cctx.fillStyle = doc.background === 'gradient' && doc.gradient
      ? (() => {
        const g = doc.gradient;
        if (g.type === 'radial') {
          const rg = cctx.createRadialGradient(doc.width / 2, doc.height / 2, 0, doc.width / 2, doc.height / 2, Math.max(doc.width, doc.height) / 2);
          rg.addColorStop(0, g.from); rg.addColorStop(1, g.to); return rg;
        }
        const a = ((g.angle || 0) * Math.PI) / 180;
        const cx = doc.width / 2, cy = doc.height / 2;
        const len = Math.abs(doc.width * Math.cos(a)) / 2 + Math.abs(doc.height * Math.sin(a)) / 2;
        const lg = cctx.createLinearGradient(cx - Math.cos(a) * len, cy - Math.sin(a) * len, cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        lg.addColorStop(0, g.from); lg.addColorStop(1, g.to); return lg;
      })()
      : doc.backgroundColor;
    cctx.fillRect(0, 0, w, h);
  }
  for (const layer of doc.layers) {
    if (layer.clipTo) drawLayerClipped(cctx, layer, 1, doc);
    else drawLayer(cctx, layer, 1);
  }
  const comp = cctx.getImageData(0, 0, w, h).data;
  const compPlanes = [new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h)];
  for (let p = 0; p < w * h; p += 1) {
    const o = p * 4;
    compPlanes[0][p] = comp[o];
    compPlanes[1][p] = comp[o + 1];
    compPlanes[2][p] = comp[o + 2];
    compPlanes[3][p] = comp[o + 3];
  }
  push(u16(1)); // RLE
  for (const plane of compPlanes) push(rleChannel(plane, w, h));

  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return new Blob([out], { type: 'image/vnd.adobe.photoshop' });
}

// Minimal reader used by the tests to prove the file is well-formed.
export function inspectPsd(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const version = view.getUint16(4);
  const channels = view.getUint16(12);
  const height = view.getUint32(14);
  const width = view.getUint32(18);
  const depth = view.getUint16(22);
  const mode = view.getUint16(24);
  let p = 26;
  p += 4 + view.getUint32(p); // colour mode data
  p += 4 + view.getUint32(p); // image resources
  const layerMaskLen = view.getUint32(p);
  p += 4;
  const layerInfoLen = view.getUint32(p);
  p += 4;
  const layerCount = view.getInt16(p);
  return { sig, version, channels, width, height, depth, mode, layerMaskLen, layerInfoLen, layerCount };
}
