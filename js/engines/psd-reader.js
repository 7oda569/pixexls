// PSD reader — a real layered Photoshop file read into layers, not flattened.
//
// What it reads: the header, every layer record (rect, blend key, opacity, flags, Pascal and Unicode
// names), section dividers so a group stays a group, and each channel's pixels (RLE, ZIP or raw).
// What it refuses: anything that is not an 8-bit RGB PSD, with a reason — never a blank document.
//
// The composite here is used to check ourselves against the merged image Photoshop stored inside the
// same file: if our blend maths is wrong, that comparison is what says so.

const BLEND = {
  'norm': 'normal', 'mul ': 'multiply', 'scrn': 'screen', 'over': 'overlay',
  'dark': 'darken', 'lite': 'lighten', 'diff': 'difference', 'smud': 'exclusion',
  'hue ': 'hue', 'sat ': 'saturation', 'colr': 'color', 'lum ': 'luminosity',
  'div ': 'colorDodge', 'idiv': 'colorBurn', 'lbrn': 'linearBurn', 'lddg': 'linearDodge',
  'hLit': 'hardLight', 'sLit': 'softLight', 'lLit': 'linearLight', 'pLit': 'pinLight', 'vLit': 'vividLight',
  'pass': 'passThrough'
};

// The modes this build can actually composite. Anything else is mapped to the nearest supported mode
// and reported — a silently ignored blend mode is a lie about the picture.
export const SUPPORTED_BLENDS = ['normal', 'multiply', 'screen', 'passThrough'];

function u8(b, o) { return b[o]; }
function u16(b, o) { return (b[o] << 8) | b[o + 1]; }
function i16(b, o) { const v = u16(b, o); return v > 0x7fff ? v - 0x10000 : v; }
function u32(b, o) { return ((b[o] << 24) >>> 0) + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]); }
function i32(b, o) { return (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]; }
function sig(b, o) { return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]); }

// PackBits, as PSD uses it per row: each row of a channel carries its own byte count first.
function unpackBits(src, start, end, out) {
  let p = start, o = 0;
  while (p < end && o < out.length) {
    const n = (src[p] << 24) >> 24; p++;
    if (n >= 0) {
      for (let i = 0; i <= n && o < out.length; i++) out[o++] = src[p++];
    } else if (n !== -128) {
      const v = src[p++];
      for (let i = 0; i < 1 - n && o < out.length; i++) out[o++] = v;
    }
  }
  return out;
}

function decodeChannel(bytes, view, start, end, compression, width, height) {
  const out = new Uint8Array(width * height);
  if (compression === 0) {
    for (let i = 0; i < out.length && start + i < end; i++) out[i] = bytes[start + i];
    return out;
  }
  if (compression === 1) {
    // RLE: a table of row byte-counts (height × 2 bytes) followed by the packed rows.
    let p = start;
    const counts = new Uint32Array(height);
    for (let y = 0; y < height; y++) { counts[y] = (bytes[p] << 8) | bytes[p + 1]; p += 2; }
    for (let y = 0; y < height; y++) {
      const rowEnd = p + counts[y];
      unpackBits(bytes, p, rowEnd, out.subarray(y * width, (y + 1) * width));
      p = rowEnd;
    }
    return out;
  }
  if (compression === 2 || compression === 3) {
    // ZIP without / with prediction. PSD writes deflate; the browser has it, node does not, so the
    // caller passes an inflate function.
    if (!view.inflate) throw new Error('zipNeedsInflate');
    const raw = view.inflate(bytes.subarray(start, end));
    if (compression === 2) { out.set(raw.subarray(0, out.length)); return out; }
    // Prediction: each byte is a delta from the one to its left, per row.
    for (let y = 0; y < height; y++) {
      const row = y * width;
      out[row] = raw[row];
      for (let x = 1; x < width; x++) out[row + x] = (raw[row + x] + out[row + x - 1]) & 0xff;
    }
    return out;
  }
  throw new Error(`unsupportedCompression:${compression}`);
}

// Find a '8BIM' + 'luni' block anywhere in a range and read its UTF-16BE name.
function findLuni(bytes, from, to) {
  for (let i = from; i + 16 <= to; i += 1) {
    if (bytes[i] === 0x38 && bytes[i + 1] === 0x42 && bytes[i + 2] === 0x49 && bytes[i + 3] === 0x4d
      && bytes[i + 4] === 0x6c && bytes[i + 5] === 0x75 && bytes[i + 6] === 0x6e && bytes[i + 7] === 0x69) {
      const len = u32(bytes, i + 8);
      const data = i + 12;
      const units = Math.min(u32(bytes, data), Math.max(0, Math.floor((len - 4) / 2)));
      let str = '';
      for (let k = 0; k < units && data + 4 + k * 2 + 1 < bytes.length; k += 1) {
        const cu = u16(bytes, data + 4 + k * 2);
        if (cu) str += String.fromCharCode(cu);
      }
      if (str) return str;
    }
  }
  return null;
}

export function readPsd(buffer, { inflate = null } = {}) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length < 40 || sig(bytes, 0) !== '8BPS') return { ok: false, reason: 'notPsd' };
  const version = u16(bytes, 4);
  if (version !== 1) return { ok: false, reason: 'psdVersion', version };
  const channels = u16(bytes, 12);
  const height = u32(bytes, 14);
  const width = u32(bytes, 18);
  const depth = u16(bytes, 22);
  const colorMode = u16(bytes, 24);
  // 3 = RGB. 8 bits per channel. Anything else is refused by name instead of producing mud.
  if (depth !== 8) return { ok: false, reason: 'psdDepth', depth };
  if (colorMode !== 3) return { ok: false, reason: 'psdColorMode', colorMode };

  let p = 26;
  const colorModeLen = u32(bytes, p); p += 4 + colorModeLen;
  const resourceLen = u32(bytes, p); p += 4 + resourceLen;
  const layerMaskLen = u32(bytes, p); p += 4;
  const layerMaskEnd = p + layerMaskLen;
  const layerInfoLen = u32(bytes, p); p += 4;
  const layerInfoEnd = p + layerInfoLen;
  const layerCount = Math.abs(i16(bytes, p)); p += 2;

  const records = [];
  for (let i = 0; i < layerCount; i++) {
    const top = i32(bytes, p), left = i32(bytes, p + 4), bottom = i32(bytes, p + 8), right = i32(bytes, p + 12);
    p += 16;
    const nch = u16(bytes, p); p += 2;
    const chans = [];
    for (let c = 0; c < nch; c++) { chans.push({ id: i16(bytes, p), len: u32(bytes, p + 2) }); p += 6; }
    p += 4; // '8BIM'
    const blendKey = sig(bytes, p); p += 4;
    const opacity = u8(bytes, p); const clipping = u8(bytes, p + 1); const flags = u8(bytes, p + 2); p += 4;
    const extraLen = u32(bytes, p); p += 4;
    const extraEnd = p + extraLen;
    const p0 = p; // where this record's extra data starts, for the fallback scan
    const maskLen = u32(bytes, p); p += 4 + maskLen;
    const rangesLen = u32(bytes, p); p += 4 + rangesLen;
    const nameLen = u8(bytes, p); p += 1;
    const pascal = String.fromCharCode(...bytes.subarray(p, p + nameLen));
    p += nameLen + ((4 - ((nameLen + 1) % 4)) % 4);
    let unicode = null, section = 0, mask = null;
    while (p + 12 <= extraEnd) {
      const s = sig(bytes, p);
      if (s !== '8BIM' && s !== '8B64') break;
      const key = sig(bytes, p + 4);
      const len = u32(bytes, p + 8);
      const data = p + 12;
      if (key === 'luni') {
        // UTF-16BE with a byte length prefix. A cut or padded name would land here as a short string,
        // so the Pascal name is kept as a fallback and the longer one wins.
        // The block holds a 4-byte count of UTF-16 code units, then that many units. The count is a
        // count, not a byte length — halving it here read every name at half its length.
        const n = Math.min(u32(bytes, data), Math.max(0, Math.floor((len - 4) / 2)));
        let str = '';
        for (let k = 0; k < n && data + 4 + k * 2 + 1 < bytes.length; k++) {
          const cu = u16(bytes, data + 4 + k * 2);
          if (cu) str += String.fromCharCode(cu);
        }
        if (str) unicode = str;
      } else if (key === 'lsct') {
        section = u32(bytes, data);
      }
      p = data + len + (len % 2);
    }
    // If the structured walk lost the Unicode name (a writer whose padding we disagree with, or a
    // block we do not model), look for the 'luni' signature inside this record's extra data rather
    // than dropping the name: a layer called "Layer" is a layer the person cannot find again.
    // Also scan when the walk produced a name shorter than the Pascal fallback: a short read would
    // otherwise be silently replaced by "Layer" and the layer would lose its name for good.
    if (!unicode || unicode.length < pascal.length) {
      const found = findLuni(bytes, p0, extraEnd);
      if (found && found.length > (unicode ? unicode.length : 0)) unicode = found;
    }
    p = extraEnd;
    records.push({
      index: i,
      rect: { top, left, bottom, right },
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top),
      channels: chans,
      blendKey,
      blend: BLEND[blendKey] || 'normal',
      blendKnown: !!BLEND[blendKey],
      passThrough: blendKey === 'pass',
      opacity: Math.round((opacity / 255) * 1000) / 1000,
      clipping,
      visible: !(flags & 2),
      // Photoshop keeps a mask length here; the pixels of a layer mask arrive as channel -2.
      hasMaskChannel: chans.some((c) => c.id === -2),
      name: unicode || pascal || '',
      pascalName: pascal,
      section
    });
  }

  // Channel pixels follow every record, in the same order.
  const view = { inflate };
  for (const rec of records) {
    const W = rec.width, H = rec.height;
    rec.planes = {};
    for (const ch of rec.channels) {
      const compression = u16(bytes, p); p += 2;
      const start = p;
      // RLE and ZIP lengths are not stored per channel; raw channels carry their own length in the
      // record, so only that case can be skipped exactly.
      if (compression === 0) {
        p = start + ch.len;
        rec.planes[ch.id] = decodeChannel(bytes, view, start, p, 0, W, H);
      } else if (compression === 1) {
        // The row-count table sits at the start of the channel, so the pixels end after the table plus
        // the sum of the rows it lists.
        let total = 0;
        for (let y = 0; y < H; y++) total += (bytes[start + y * 2] << 8) | bytes[start + y * 2 + 1];
        const end = start + 2 * H + total;
        rec.planes[ch.id] = decodeChannel(bytes, view, start, end, 1, W, H);
        if (typeof process !== 'undefined' && process.env && process.env.PSD_DEBUG) console.log('[ch]', rec.name, ch.id, 'comp', compression, 'start', start, 'end', end, 'len', ch.len);
        p = end;
      } else {
        // The record's channel length counts the 2-byte compression tag we just read, so the data ends
        // two bytes earlier than start + len. Reading it the naive way walked two bytes further on every
        // channel, and the drift is what surfaced later as «unsupportedCompression».
        const end = start + Math.max(0, ch.len - 2);
        rec.planes[ch.id] = decodeChannel(bytes, view, start, end, compression, W, H);
        p = end;
      }
    }
  }

  // Assemble groups: a record with section 1/2 opens a folder, section 3 closes it.
  // A PSD stores layers bottom-to-top, and a group as: [divider] …children… [folder record]. So a
  // divider opens the run that the following folder record will name, and the run is reversed at the
  // end so the tree reads top-first like the layers panel does.
  const roots = [];
  let pending = null;
  for (const rec of records) {
    if (rec.section === 3) { pending = []; continue; }
    if (rec.section === 1 || rec.section === 2) {
      const group = {
        kind: 'group', name: rec.name, opacity: rec.opacity, visible: rec.visible,
        blend: rec.blend, passThrough: rec.passThrough === true,
        children: (pending || []).reverse()
      };
      pending = null;
      roots.push(group);
      continue;
    }
    const node = { kind: 'layer', rec };
    if (pending) pending.push(node); else roots.push(node);
  }
  roots.reverse();

  // The merged image at the end of the file is Photoshop's own answer — the yardstick for our maths.
  let merged = null;
  const afterChannels = p;
  try {
    // The channel data ends where the global layer mask info begins; taking the position from where the
    // pixels stopped is exact, while the section lengths are padded and drift by a few bytes.
    // Some writers omit the (usually empty) global layer mask info block, so decide by size: if the
    // rest of the file is exactly one raw image, the pixels start here.
    let q = afterChannels;
    // The merged image carries the colour channels only (no alpha), so compare against both counts.
    const here = u16(bytes, q);
    const rest = bytes.length - q;
    const looksLikeImage = (here === 0 || here === 1) && (rest === 2 + width * height * 3 || rest === 2 + width * height * channels);
    if (!looksLikeImage) {
      const globalMaskLen = u32(bytes, q); q += 4 + globalMaskLen;
    }
    if (q < bytes.length) {
      const compression = u16(bytes, q); q += 2;
      // eslint-disable-next-line no-console
      if (typeof process !== 'undefined' && process.env && process.env.PSD_DEBUG) console.log('[psd] afterChannels', afterChannels, 'globalMaskLen', globalMaskLen, 'compression', compression);
      if ((compression === 0 || compression === 1) && channels >= 3) {
        merged = { width, height, channels, planes: [] };
        if (compression === 0) {
          for (let c = 0; c < channels; c++) {
            merged.planes.push(bytes.subarray(q + c * width * height, q + (c + 1) * width * height));
          }
        } else {
          // RLE merged image: a row-count table per channel, then the packed rows.
          let rp = q;
          for (let c = 0; c < channels; c++) {
            const counts = new Uint32Array(height);
            for (let y = 0; y < height; y++) { counts[y] = (bytes[rp] << 8) | bytes[rp + 1]; rp += 2; }
            const plane = new Uint8Array(width * height);
            for (let y = 0; y < height; y++) {
              const end = rp + counts[y];
              unpackBits(bytes, rp, end, plane.subarray(y * width, (y + 1) * width));
              rp = end;
            }
            merged.planes.push(plane);
          }
        }
      }
    }
  } catch { merged = null; }

  return {
    ok: true,
    width, height, channels, depth, colorMode,
    layers: roots,
    flat: records,
    merged,
    unmappedBlends: [...new Set(records.map((r) => r.blendKey).filter((k) => BLEND[k] && !SUPPORTED_BLENDS.includes(BLEND[k])))],
    unknownBlends: [...new Set(records.map((r) => r.blendKey).filter((k) => !BLEND[k]))]
  };
}

// One layer's pixels as RGBA, ready for a canvas. Transparency channel -1 is the alpha.
export function layerToRgba(rec) {
  const W = rec.width, H = rec.height;
  const out = new Uint8ClampedArray(W * H * 4);
  const R = rec.planes[0], G = rec.planes[1], B = rec.planes[2], A = rec.planes[-1];
  for (let i = 0; i < W * H; i++) {
    out[i * 4] = R ? R[i] : 0;
    out[i * 4 + 1] = G ? G[i] : 0;
    out[i * 4 + 2] = B ? B[i] : 0;
    out[i * 4 + 3] = A ? A[i] : 255;
  }
  return out;
}

const blendPixel = (mode, b, s) => {
  if (mode === 'multiply') return (b * s) / 255;
  if (mode === 'screen') return 255 - ((255 - b) * (255 - s)) / 255;
  return s;
};

// Composite the tree the way the file describes it, so the result can be compared with `merged`.
export function compositePsd(parsed, { width = parsed.width, height = parsed.height, isolateGroups = false } = {}) {
  const out = new Float32Array(width * height * 3);
  const draw = (node, dst, alphaScale) => {
    if (node.kind === 'group') {
      // Pass-through (the default for a group in Photoshop) means the children blend against whatever is
      // below the group, not against an isolated buffer. Isolating it first is what turns a multiply
      // inside a group into a normal-looking blend.
      if (node.passThrough && !isolateGroups) {
        const scale = node.visible === false ? 0 : node.opacity * alphaScale;
        for (const child of [...node.children].reverse()) draw(child, dst, scale);
        return;
      }
      // A group composites into its own buffer, then lands on the parent with the group's opacity.
      // dst is {rgb, alpha}, not an array: its length is undefined, and a zero-length buffer here made
      // every group read back as NaN instead of pixels.
      const inner = new Float32Array(width * height * 3);
      const innerAlpha = new Float32Array(width * height);
      for (const child of [...node.children].reverse()) draw(child, { rgb: inner, alpha: innerAlpha }, 1);
      const ga = node.visible === false ? 0 : node.opacity * alphaScale;
      for (let i = 0; i < width * height; i++) {
        const a = innerAlpha[i] * ga;
        if (!a) continue;
        for (let c = 0; c < 3; c++) dst.rgb[i * 3 + c] = dst.rgb[i * 3 + c] * (1 - a) + inner[i * 3 + c] * a;
        dst.alpha[i] = Math.min(1, dst.alpha[i] + a);
      }
      return;
    }
    const rec = node.rec;
    if (rec.visible === false) return;
    const rgba = layerToRgba(rec);
    const mode = SUPPORTED_BLENDS.includes(rec.blend) ? rec.blend : 'normal';
    for (let y = 0; y < rec.height; y++) {
      const dy = rec.rect.top + y;
      if (dy < 0 || dy >= height) continue;
      for (let x = 0; x < rec.width; x++) {
        const dx = rec.rect.left + x;
        if (dx < 0 || dx >= width) continue;
        const s = (y * rec.width + x) * 4;
        const a = (rgba[s + 3] / 255) * rec.opacity * alphaScale;
        if (!a) continue;
        const d = dy * width + dx;
        for (let c = 0; c < 3; c++) {
          const blended = blendPixel(mode, dst.rgb[d * 3 + c], rgba[s + c]);
          dst.rgb[d * 3 + c] = dst.rgb[d * 3 + c] * (1 - a) + blended * a;
        }
        dst.alpha[d] = Math.min(1, dst.alpha[d] + a);
      }
    }
  };
  const root = { rgb: out, alpha: new Float32Array(width * height) };
  for (const node of [...parsed.layers].reverse()) draw(node, root, 1);
  return { rgb: out, alpha: root.alpha };
}

// Compare our composite with the merged image stored in the file: the number that proves the maths.
export function compareWithMerged(parsed, composite) {
  const m = parsed.merged;
  if (!m) return null;
  const W = parsed.width, H = parsed.height;
  let max = 0, sum = 0, n = 0;
  const perChannel = [0, 0, 0];
  for (let i = 0; i < W * H; i++) {
    for (let c = 0; c < 3; c++) {
      const ours = composite.rgb[i * 3 + c];
      const theirs = m.planes[c] ? m.planes[c][i] : 0;
      const diff = Math.abs(ours - theirs);
      if (diff > max) max = diff;
      if (diff > perChannel[c]) perChannel[c] = diff;
      sum += diff; n++;
    }
  }
  return { max: Math.round(max * 10) / 10, mean: Math.round((sum / n) * 100) / 100, maxPerChannel: perChannel.map((v) => Math.round(v * 10) / 10) };
}
