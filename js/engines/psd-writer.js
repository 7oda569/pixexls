// PSD writer — a real layered Photoshop file (8-bit RGB, RLE-compressed).
// Every layer keeps its name, opacity, blend mode and visibility; pixels are baked
// with the layer's transform, colour adjustments, filters and mask applied.
import { makeCanvas } from './canvas-factory.js';
import { drawLayerClipped } from './clip-engine.js';
import { drawLayer } from './render-engine.js';
import { renderMask } from './mask-engine.js';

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

// ZIP (zlib) for a channel, and the smaller of RLE/ZIP wins per channel. Photographic content compresses
// better with ZIP; flat graphics usually better with RLE — so the choice is made per channel, from the
// bytes, not from a preference. The 2-byte compression tag in front is what tells the reader which one.
async function deflateBytes(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate');
    const stream = new Blob([bytes]).stream().pipeThrough(cs);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch { return null; }
}

async function channelData(plane, width, height, compressed) {
  const rle = rleChannel(plane, width, height);
  if (!compressed) return { data: rle, kind: 'rle' };
  const zip = await deflateBytes(plane);
  if (!zip) return { data: rle, kind: 'rle' };
  const zipped = new Uint8Array(2 + zip.length);
  zipped[0] = 0; zipped[1] = 2; // compression = ZIP without prediction
  zipped.set(zip, 2);
  return zipped.length < rle.length ? { data: zipped, kind: 'zip' } : { data: rle, kind: 'rle' };
}

function pascalName(name) {
  const ascii = String(name || 'Layer').replace(/[^\x20-\x7e]/g, '').trim() || 'Layer';
  const bytes = [];
  const max = 255;
  const str = ascii.slice(0, max);
  bytes.push(str.length);
  for (let i = 0; i < str.length; i += 1) bytes.push(str.charCodeAt(i));
  // A Pascal string in a PSD is padded so the WHOLE block (length byte included) is a multiple of 4.
  // This used to test (length + 1), which left a 5-character name at 7 bytes instead of 8: every
  // reader after it — including ours — then walked one byte into the next block and lost the name.
  while (bytes.length % 4 !== 0) bytes.push(0);
  return bytes;
}

function unicodeNameBlock(name) {
  const chars = Array.from(String(name || 'Layer'));
  const bytes = [];
  bytes.push(0x38, 0x42, 0x49, 0x4d); // '8BIM'
  bytes.push(0x6c, 0x75, 0x6e, 0x69); // 'luni'
  // The length covers the 4-byte count plus the UTF-16 code units actually written (a character
  // outside the BMP is written as two units, so counting characters here would be short).
  const units = chars.reduce((n, ch) => n + (ch.codePointAt(0) > 0xffff ? 2 : 1), 0);
  const len = 4 + units * 2;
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

// The layer's mask as an 8-bit grey plane: 255 where the layer shows, 0 where it is hidden. Masks in
// this app are alpha-based, so the alpha channel of the mask canvas is exactly that value.
function maskPlaneFor(layer, w, h) {
  if (!layer || !layer.mask || layer.mask.enabled === false) return null;
  try {
    const canvas = renderMask(layer);
    if (!canvas || !canvas.width) return null;
    const src = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data;
    const plane = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = Math.min(canvas.width - 1, Math.round((x / w) * canvas.width));
        const sy = Math.min(canvas.height - 1, Math.round((y / h) * canvas.height));
        plane[y * w + x] = src[(sy * canvas.width + sx) * 4 + 3];
      }
    }
    return plane;
  } catch { return null; }
}

// The box a layer's own pixels occupy, in artboard coordinates. A layer with nothing drawn in it still
// needs a rectangle a PSD reader accepts, so it gets one pixel at the top-left corner.

// The file's layer order is bottom-to-top, and a group is written as three things in that order: a
// section divider (type 3) that opens the run, the children, then the folder record itself (type 1 open,
// 2 closed). Our reader — and Photoshop, and Photopea — rebuild the tree from exactly that.
function emitOrder(layers, groups) {
  const byId = new Map((groups || []).map((g) => [g.id, g]));
  const out = [];
  const used = new Set();
  const emitGroup = (groupId) => {
    const group = byId.get(groupId);
    const children = layers.filter((l) => l.group === groupId);
    if (!group || !children.length) return;
    out.push({ kind: 'divider', group });
    for (const child of children) {
      if (child.group && child.group !== groupId && byId.has(child.group)) emitGroup(child.group);
      else out.push({ kind: 'layer', layer: child });
    }
    out.push({ kind: 'folder', group });
    used.add(groupId);
  };
  for (const layer of layers) {
    if (layer.group && byId.has(layer.group)) { if (!used.has(layer.group)) emitGroup(layer.group); }
    else out.push({ kind: 'layer', layer });
  }
  return out;
}

function contentRect(pixels, w, h) {
  let top = h; let left = w; let right = -1; let bottom = -1;
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    for (let x = 0; x < w; x += 1) {
      if (pixels[(row + x) * 4 + 3] !== 0) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  if (right < left || bottom < top) return { top: 0, left: 0, bottom: 1, right: 1 };
  return { top, left, bottom: bottom + 1, right: right + 1 };
}

function layerPixels(doc, layer, { withoutMask = false } = {}) {
  const canvas = makeCanvas(doc.width, doc.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const copy = { ...layer, visible: true };
  // A layer mask is written as its own channel (id -2), so the pixels must not have it baked in twice.
  if (withoutMask && copy.mask) copy.mask = null;
  drawLayer(ctx, copy, 1);
  return ctx.getImageData(0, 0, doc.width, doc.height).data;
}

export async function buildPsd(doc, { compressed = false } = {}) {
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
  // Dividers are written through the same record code as a layer — a zero-size layer that carries a
  // section type. Reusing the proven path keeps every length and padding rule in one place.
  const ordered = emitOrder(layers, doc.groups).map((item) => {
    if (item.kind === 'layer') return item;
    const isFolder = item.kind === 'folder';
    const name = isFolder ? (item.group.name || 'Group') : '</Layer group>';
    return {
      kind: 'layer',
      layer: {
        id: `__section-${isFolder ? 'folder' : 'end'}-${item.group.id}`,
        name,
        type: 'raster',
        visible: isFolder ? item.group.visible !== false : true,
        x: 0, y: 0, w: 0, h: 0,
        ops: [],
        opacity: isFolder ? (item.group.opacity ?? 1) : 1,
        blend: isFolder ? (item.group.blend || 'normal') : 'normal',
        section: isFolder ? (item.group.visible === false ? 2 : 1) : 3
      }
    };
  });
  for (let i = 0; i < ordered.length; i += 1) {
    const item = ordered[i];
    const layer = item.layer;
    // The mask goes into a real channel and a real mask block, so a PSD editor shows an editable mask
    // instead of pixels we already cut. Without a mask the layer is written exactly as before.
    const maskPlane = maskPlaneFor(layer, w, h);
    const pixels = layerPixels(doc, layer, { withoutMask: !!maskPlane });
    // Every layer used to be written at the full artboard size, so a small picture on a big canvas cost
    // the same as a full one and cropping a layer saved no bytes at all. The rectangle written here is
    // the box its own pixels occupy (the layer's edges are not trusted: an effect can spill past them).
    const rect = contentRect(pixels, w, h);
    const rw = rect.right - rect.left;
    const rh = rect.bottom - rect.top;
    const planes = [
      { id: -1, plane: new Uint8Array(rw * rh) },
      { id: 0, plane: new Uint8Array(rw * rh) },
      { id: 1, plane: new Uint8Array(rw * rh) },
      { id: 2, plane: new Uint8Array(rw * rh) }
    ];
    for (let y = 0; y < rh; y += 1) {
      for (let x = 0; x < rw; x += 1) {
        const o = ((rect.top + y) * w + (rect.left + x)) * 4;
        const p = y * rw + x;
        planes[0].plane[p] = pixels[o + 3];
        planes[1].plane[p] = pixels[o];
        planes[2].plane[p] = pixels[o + 1];
        planes[3].plane[p] = pixels[o + 2];
      }
    }
    const encoded = [];
    for (const c of planes) {
      const got = await channelData(c.plane, rw, rh, compressed);
      encoded.push({ id: c.id, data: got.data, kind: got.kind });
    }
    if (maskPlane) {
      const maskCrop = new Uint8Array(rw * rh);
      for (let y = 0; y < rh; y += 1) {
        for (let x = 0; x < rw; x += 1) maskCrop[y * rw + x] = maskPlane[(rect.top + y) * w + (rect.left + x)];
      }
      const got = await channelData(maskCrop, rw, rh, compressed);
      encoded.push({ id: -2, data: got.data, kind: got.kind });
    }

    const rec = [];
    rec.push(...u32(rect.top), ...u32(rect.left), ...u32(rect.bottom), ...u32(rect.right)); // top,left,bottom,right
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
    // Bit 1 means HIDDEN (Photoshop's own convention, and what our reader expects): 0 shows the layer.
    rec.push(layer.visible === false ? 0x02 : 0x00); // flags
    rec.push(0);                                    // filler
    const nameBytes = pascalName(layer.name);
    const unicode = unicodeNameBlock(layer.name);
    // extra data = mask data + blending ranges + pascal name + 'luni' unicode name
    // Mask block: rect, default colour, flags (bit 1 = the mask is disabled), two bytes of padding.
    const maskBlock = maskPlane
      ? [...u32(rect.top), ...u32(rect.left), ...u32(rect.bottom), ...u32(rect.right), 0, 0, 0, 0]
      : [];
    // A group record carries its section type in an 'lsct' block: 0 = other, 1 = open folder,
    // 2 = closed folder, 3 = the divider that closes a run. Without it the file is a flat list.
    const lsct = layer.section
      ? [...Array.from('8BIM', (c) => c.charCodeAt(0)), ...Array.from('lsct', (c) => c.charCodeAt(0)), ...u32(12), ...u32(layer.section), ...Array.from('8BIM', (c) => c.charCodeAt(0)), ...u32(0)]
      : [];
    const extraLen = 4 + maskBlock.length + 4 + nameBytes.length + unicode.length + lsct.length;
    rec.push(...u32(extraLen));
    rec.push(...u32(maskBlock.length));             // layer mask data length
    for (const b of maskBlock) rec.push(b);
    rec.push(...u32(0));                            // blending ranges length
    rec.push(...nameBytes);
    rec.push(...unicode);
    if (lsct.length) rec.push(...lsct);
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
  push(u16(ordered.length));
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
  // The merged section carries ONE compression tag for all four channels, so the choice is made on the
  // total, not per channel.
  let mergedKind = 'rle';
  let merged = compPlanes.map((plane) => rleChannel(plane, w, h));
  if (compressed) {
    const zips = [];
    let ok = true;
    for (const plane of compPlanes) {
      const zip = await deflateBytes(plane);
      if (!zip) { ok = false; break; }
      zips.push(zip);
    }
    if (ok) {
      const rleTotal = merged.reduce((t, c) => t + c.length, 0);
      const zipTotal = zips.reduce((t, c) => t + c.length, 0);
      if (zipTotal < rleTotal) { merged = zips; mergedKind = 'zip'; }
    }
  }
  push(u16(mergedKind === 'zip' ? 2 : 1)); // 1 = RLE, 2 = ZIP — one tag for all four channels
  for (const chunk of merged) push(chunk);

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
