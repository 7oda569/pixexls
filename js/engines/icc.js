// Colour management (req. 110) — the profile an image carries, and getting its colours right.
//
// A JPEG from a camera or a PNG from a design tool is often in Display P3, Adobe RGB or a scanner's
// own space. Painting those numbers straight onto an sRGB canvas makes reds dull and greens wrong.
// This module reads the ICC profile out of the file, converts matrix/TRC profiles (the kind cameras,
// monitors and phone screens use) into sRGB with real colour science, and says plainly when a
// profile is the other kind — a LUT/CLUT profile (CMYK presses, scanners) — which needs a full
// CLUT interpolator and is not something this build pretends to do.

const D50_TO_D65 = [
  [0.9555766, -0.0230393, 0.0631636],
  [-0.0282895, 1.0099416, 0.0210077],
  [0.0122982, -0.0204830, 1.3299098]
];

const XYZ_TO_SRGB = [
  [3.2404542, -1.5371385, -0.4985314],
  [-0.9692660, 1.8760108, 0.0415560],
  [0.0556434, -0.2040259, 1.0572252]
];

const SRGB_TO_XYZ = [
  [0.4124564, 0.3575761, 0.1804375],
  [0.2126729, 0.7151522, 0.0721750],
  [0.0193339, 0.1191920, 0.9503041]
];

const mul = (m, v) => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]
];

const srgbEncode = (v) => {
  const c = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(Math.max(0, v), 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(c * 255)));
};
const srgbDecode = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

// ---------- reading the profile ----------
const sig = (view, at) => String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));
const s15f16 = (view, at) => view.getInt32(at) / 65536;

function readDescription(view, offset, size) {
  if (size < 12) return '';
  const type = sig(view, offset);
  if (type === 'desc') {
    const count = view.getUint32(offset + 8);
    let out = '';
    for (let i = 0; i < Math.min(count, 120); i += 1) {
      const code = view.getUint8(offset + 12 + i);
      if (!code) break;
      out += String.fromCharCode(code);
    }
    return out.trim();
  }
  if (type === 'mluc') {
    const count = view.getUint32(offset + 8);
    const recSize = view.getUint32(offset + 12);
    if (!count) return '';
    const len = view.getUint32(offset + 20);
    const off = view.getUint32(offset + 24);
    let out = '';
    for (let i = 0; i < Math.min(len / 2, 120); i += 1) {
      out += String.fromCharCode(view.getUint16(offset + off + i * 2));
    }
    void recSize;
    return out.trim();
  }
  return '';
}

function readCurve(view, offset, size) {
  const type = sig(view, offset);
  if (type !== 'curv') return null;
  const count = view.getUint32(offset + 8);
  if (count === 0) return { type: 'curv', gamma: 1, table: null };
  if (count === 1) return { type: 'curv', gamma: view.getUint16(offset + 12) / 256, table: null };
  const table = new Float32Array(count);
  for (let i = 0; i < count; i += 1) table[i] = view.getUint16(offset + 12 + i * 2) / 65535;
  return { type: 'curv', gamma: null, table };
}

const applyCurve = (curve, v) => {
  if (!curve) return v;
  if (curve.table) {
    const n = curve.table.length;
    const x = Math.max(0, Math.min(1, v)) * (n - 1);
    const i = Math.floor(x);
    const f = x - i;
    const a = curve.table[i];
    const b = curve.table[Math.min(n - 1, i + 1)];
    return a + (b - a) * f;
  }
  const g = curve.gamma || 1;
  return Math.pow(Math.max(0, v), g);
};

// Header + tag table + the three tags that decide whether a matrix/TRC profile is usable.
export function parseIcc(bytes) {
  if (!bytes || bytes.byteLength < 132) return { ok: false, reason: 'tooSmall' };
  const view = new DataView(bytes.buffer ? bytes.buffer : bytes, bytes.byteOffset || 0, bytes.byteLength);
  const size = view.getUint32(0);
  if (sig(view, 36) !== 'acsp') return { ok: false, reason: 'notIcc' };
  const colorSpace = sig(view, 16).trim();
  const pcs = sig(view, 20).trim();
  const profileClass = sig(view, 12).trim();
  const tagCount = view.getUint32(128);
  const tags = {};
  for (let i = 0; i < Math.min(tagCount, 64); i += 1) {
    const at = 132 + i * 12;
    if (at + 12 > bytes.byteLength) break;
    const name = sig(view, at);
    const offset = view.getUint32(at + 4);
    const len = view.getUint32(at + 8);
    if (offset + 8 > bytes.byteLength) continue;
    tags[name] = { offset, len };
  }
  const description = tags.desc ? readDescription(view, tags.desc.offset, tags.desc.len) : '';
  const hasMatrix = tags.rXYZ && tags.gXYZ && tags.bXYZ;
  const hasCurves = tags.rTRC && tags.gTRC && tags.bTRC;
  const matrix = hasMatrix
    ? [
        [s15f16(view, tags.rXYZ.offset + 8), s15f16(view, tags.gXYZ.offset + 8), s15f16(view, tags.bXYZ.offset + 8)],
        [s15f16(view, tags.rXYZ.offset + 12), s15f16(view, tags.gXYZ.offset + 12), s15f16(view, tags.bXYZ.offset + 12)],
        [s15f16(view, tags.rXYZ.offset + 16), s15f16(view, tags.gXYZ.offset + 16), s15f16(view, tags.bXYZ.offset + 16)]
      ]
    : null;
  const curves = hasCurves
    ? {
        r: readCurve(view, tags.rTRC.offset, tags.rTRC.len),
        g: readCurve(view, tags.gTRC.offset, tags.gTRC.len),
        b: readCurve(view, tags.bTRC.offset, tags.bTRC.len)
      }
    : null;
  const isLut = !!(tags.A2B0 || tags.A2B1);
  const supported = !!(matrix && curves) && !isLut && colorSpace === 'RGB';
  return {
    ok: true,
    size,
    colorSpace,
    pcs,
    profileClass,
    description: description || `${colorSpace} profile`,
    matrix,
    curves,
    isLut,
    supported,
    reason: supported ? '' : isLut ? 'lutProfile' : colorSpace !== 'RGB' ? 'notRgb' : 'noMatrix'
  };
}

// Pull the profile out of the file itself: JPEG keeps it in APP2 «ICC_PROFILE» chunks (possibly
// split), PNG in an iCCP chunk (zlib). WebP can carry ICCP too.
export function extractProfile(bytes) {
  if (!bytes || bytes.byteLength < 16) return null;
  const view = new DataView(bytes.buffer ? bytes.buffer : bytes, bytes.byteOffset || 0, bytes.byteLength);
  const b = (i) => view.getUint8(i);
  // JPEG
  if (b(0) === 0xff && b(1) === 0xd8) {
    let i = 2;
    const chunks = [];
    while (i + 4 < bytes.byteLength) {
      if (b(i) !== 0xff) { i += 1; continue; }
      const marker = b(i + 1);
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const len = view.getUint16(i + 2);
      if (marker === 0xda) break; // start of scan: metadata is over
      if (marker === 0xe2 && len > 16) {
        const head = String.fromCharCode(b(i + 4), b(i + 5), b(i + 6), b(i + 7), b(i + 8), b(i + 9), b(i + 10), b(i + 11), b(i + 12), b(i + 13), b(i + 14));
        if (head === 'ICC_PROFILE') {
          const seq = b(i + 15);
          chunks[seq] = bytes.slice(i + 16, i + 2 + len);
        }
      }
      i += 2 + len;
    }
    const parts = chunks.filter(Boolean);
    if (!parts.length) return null;
    const total = parts.reduce((n, p) => n + p.byteLength, 0);
    const out = new Uint8Array(total);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.byteLength; }
    return out;
  }
  // PNG: look for the iCCP chunk name in the first 64KB; the data after it is zlib-compressed, and
  // this build reads only the profile name from it (a compressed profile needs inflate).
  const head = [];
  for (let i = 0; i < Math.min(bytes.byteLength, 64); i += 1) head.push(String.fromCharCode(b(i)));
  if (head.join('').includes('PNG')) {
    const marker = 'iCCP';
    for (let i = 8; i + 8 < bytes.byteLength; i += 1) {
      if (b(i) === 0x69 && b(i + 1) === 0x43 && b(i + 2) === 0x43 && b(i + 3) === 0x50) {
        const len = view.getUint32(i - 4);
        let name = '';
        for (let k = i + 4; k < i + 4 + Math.min(len, 80); k += 1) {
          const c = b(k);
          if (!c) break;
          name += String.fromCharCode(c);
        }
        return { png: true, name, compressed: true };
      }
    }
  }
  return null;
}

// device RGB (0..255, the way pixels arrive) → linear → PCS XYZ (D50) → D65 → linear sRGB (0..255)
export function iccToSrgb(profile) {
  if (!profile || !profile.supported) return null;
  const { matrix, curves } = profile;
  return (r, g, b) => {
    const lin = [
      applyCurve(curves.r, r / 255),
      applyCurve(curves.g, g / 255),
      applyCurve(curves.b, b / 255)
    ];
    const xyzD50 = mul(matrix, lin);
    const xyz = mul(D50_TO_D65, xyzD50);
    const srgb = mul(XYZ_TO_SRGB, xyz);
    return [srgbEncode(srgb[0]), srgbEncode(srgb[1]), srgbEncode(srgb[2])];
  };
}

// sRGB → the profile's own space, for soft proofing: what this picture looks like on that device.
export function srgbToIcc(profile) {
  if (!profile || !profile.supported) return null;
  const inv = invert3(profile.matrix);
  const curves = profile.curves;
  const invCurve = (curve, v) => {
    if (!curve) return v;
    if (curve.table) {
      // walk the table backwards; it is monotonic for every real profile
      const t = curve.table;
      for (let i = 1; i < t.length; i += 1) {
        if (t[i] >= v) {
          const a = t[i - 1], b2 = t[i];
          const f = b2 === a ? 0 : (v - a) / (b2 - a);
          return (i - 1 + f) / (t.length - 1);
        }
      }
      return 1;
    }
    return Math.pow(Math.max(0, v), 1 / (curve.gamma || 1));
  };
  return (r, g, b) => {
    const lin = [srgbDecode(r / 255), srgbDecode(g / 255), srgbDecode(b / 255)];
    const xyz = mul(SRGB_TO_XYZ, lin);
    const xyzD50 = mul(invert3(D50_TO_D65), xyz);
    const dev = mul(inv, xyzD50);
    return [
      Math.max(0, Math.min(255, Math.round(invCurve(curves.r, dev[0]) * 255))),
      Math.max(0, Math.min(255, Math.round(invCurve(curves.g, dev[1]) * 255))),
      Math.max(0, Math.min(255, Math.round(invCurve(curves.b, dev[2]) * 255)))
    ];
  };
}

function invert3(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (!det) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  return [
    [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
    [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
    [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det]
  ];
}

// Rewrites the pixels of a canvas through a per-pixel transform.
export function transformCanvas(canvas, transform) {
  if (!transform || !canvas) return canvas;
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height);
  const px = data.data;
  const lut = new Map();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const key = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
    let out = lut.get(key);
    if (!out) {
      out = transform(px[i], px[i + 1], px[i + 2]);
      lut.set(key, out);
    }
    px[i] = out[0];
    px[i + 1] = out[1];
    px[i + 2] = out[2];
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

export function describeProfile(profile, ar = true) {
  if (!profile) return ar ? 'ملف من غير بروفايل مضمّن' : 'No embedded profile';
  if (!profile.ok) return ar ? 'بروفايل غير مقروء' : 'Unreadable profile';
  const kind = profile.isLut
    ? (ar ? 'LUT/CLUT' : 'LUT/CLUT')
    : profile.supported ? (ar ? 'مصفوفة + منحنى' : 'matrix + curve') : (ar ? 'نوع مش مدعوم' : 'unsupported kind');
  return `${profile.description} · ${profile.colorSpace} · ${kind}`;
}

// A profile as it lives on a layer: the numbers, not the bytes. Curves become 256-sample tables so
// the document stays small and survives a save/reload (a Float32Array does not survive JSON).
export function profileToStorable(profile) {
  if (!profile || !profile.ok) return null;
  const sample = (curve) => {
    if (!curve) return null;
    const out = new Array(256);
    for (let i = 0; i < 256; i += 1) out[i] = Math.round(applyCurve(curve, i / 255) * 10000) / 10000;
    return out;
  };
  return {
    description: profile.description,
    colorSpace: profile.colorSpace,
    supported: !!profile.supported,
    isLut: !!profile.isLut,
    reason: profile.reason || '',
    matrix: profile.matrix,
    curves: profile.curves ? { r: sample(profile.curves.r), g: sample(profile.curves.g), b: sample(profile.curves.b) } : null
  };
}

export function profileFromStorable(stored) {
  if (!stored) return null;
  const curve = (table) => (table ? { type: 'curv', gamma: null, table } : null);
  return {
    ok: true,
    description: stored.description || '',
    colorSpace: stored.colorSpace || '',
    supported: !!stored.supported,
    isLut: !!stored.isLut,
    reason: stored.reason || '',
    matrix: stored.matrix || null,
    curves: stored.curves ? { r: curve(stored.curves.r), g: curve(stored.curves.g), b: curve(stored.curves.b) } : null
  };
}

export function isSrgbLike(profile) {
  if (!profile) return true;
  const d = String(profile.description || '').toLowerCase();
  return /srgb/.test(d);
}
