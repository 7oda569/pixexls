// Upload checks (req. 336): a file is what its bytes say it is, not what its name says. The MIME type
// the browser reports comes from the extension on most systems, so a .png that is really an HTML page
// passes a type check and fails here.

const SIGNATURES = [
  { kind: 'png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], mime: 'image/png' },
  { kind: 'jpeg', bytes: [0xff, 0xd8, 0xff], mime: 'image/jpeg' },
  { kind: 'gif', bytes: [0x47, 0x49, 0x46, 0x38], mime: 'image/gif' },
  { kind: 'webp', bytes: [0x52, 0x49, 0x46, 0x46], extra: { at: 8, bytes: [0x57, 0x45, 0x42, 0x50] }, mime: 'image/webp' },
  // The formats a phone camera and a designer's asset folder actually contain. BMP and AVIF were
  // rejected before this, and an SVG was rejected because it is text, not a byte signature.
  { kind: 'bmp', bytes: [0x42, 0x4d], mime: 'image/bmp' },
  { kind: 'avif', extra: { at: 4, bytes: [0x66, 0x74, 0x79, 0x70] }, mime: 'image/avif' },
  { kind: 'glb', bytes: [0x67, 0x6c, 0x54, 0x46], mime: 'model/gltf-binary' },
  { kind: 'mp4', extra: { at: 4, bytes: [0x66, 0x74, 0x79, 0x70] }, mime: 'video/mp4' },
  { kind: 'pdf', bytes: [0x25, 0x50, 0x44, 0x46], mime: 'application/pdf' },
  { kind: 'json', bytes: [0x7b], mime: 'application/json' }
];

// Limits are per kind and stated in the panel, so the number the user reads is the number enforced.
export const LIMITS = {
  image: 40 * 1024 * 1024,
  video: 400 * 1024 * 1024,
  model: 120 * 1024 * 1024,
  project: 120 * 1024 * 1024,
  other: 60 * 1024 * 1024
};

const KIND_LIMIT = { png: 'image', jpeg: 'image', webp: 'image', gif: 'image', bmp: 'image', avif: 'image', svg: 'image', glb: 'model', mp4: 'video', pdf: 'other', json: 'project' };

export const ACCEPTED = {
  image: ['png', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg'],
  video: ['mp4'],
  model: ['glb'],
  project: ['json']
};

function head(bytes, n) {
  return Array.prototype.slice.call(bytes, 0, n);
}

function matches(headBytes, sig) {
  if (!sig.bytes) return true;
  const at = sig.at || 0;
  for (let i = 0; i < sig.bytes.length; i += 1) {
    if (headBytes[at + i] !== sig.bytes[i]) return false;
  }
  return true;
}

// An SVG is text: `<svg` or an XML prologue followed by `<svg`. It is decoded through <img>, which does
// not run scripts, so it is as safe here as a PNG.
function looksLikeSvg(bytes) {
  const n = Math.min(bytes.length, 512);
  let text = '';
  for (let i = 0; i < n; i += 1) text += String.fromCharCode(bytes[i]);
  return /<svg[\s>]/i.test(text);
}

export function sniffBytes(bytes) {
  if (!bytes || !bytes.length) return null;
  if (looksLikeSvg(bytes)) return 'svg';
  const first = head(bytes, 16);
  for (const sig of SIGNATURES) {
    if (sig.extra) {
      if (matches(first, { at: sig.extra.at, bytes: sig.extra.bytes }) && matches(first, sig)) return sig.kind;
    } else if (matches(first, sig)) return sig.kind;
  }
  return null;
}

export function humanSize(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${Math.round((n / (1024 * 1024)) * 10) / 10}MB`;
  if (n >= 1024) return `${Math.round(n / 1024)}KB`;
  return `${n}B`;
}

// Reads the first bytes of the file and decides. `expect` is one of ACCEPTED's keys; with no
// expectation any known kind passes.
export async function checkFile(file, { expect = null } = {}) {
  if (!file) return { ok: false, reason: 'noFile' };
  const kindLimit = expect || 'other';
  const limit = LIMITS[kindLimit] || LIMITS.other;
  if (file.size > limit) return { ok: false, reason: 'tooBig', size: file.size, limit };
  if (!file.size) return { ok: false, reason: 'empty' };
  const slice = file.slice(0, 16);
  const bytes = new Uint8Array(await slice.arrayBuffer().catch(() => new ArrayBuffer(0)));
  const kind = sniffBytes(bytes);
  if (!kind) return { ok: false, reason: 'unknownType', size: file.size };
  if (expect && !(ACCEPTED[expect] || []).includes(kind)) {
    return { ok: false, reason: 'wrongKind', kind, expected: ACCEPTED[expect], size: file.size };
  }
  return { ok: true, kind, size: file.size, limit };
}

export function reasonText(reason, ar = true) {
  const map = {
    noFile: ['مفيش ملف', 'No file'],
    empty: ['الملف فاضي', 'The file is empty'],
    tooBig: ['الملف أكبر من الحد', 'The file is over the limit'],
    unknownType: ['مش عارف نوع الملف من محتواه — مش صورة ولا فيديو معروف', 'The file type cannot be read from its contents'],
    wrongKind: ['نوع الملف مش مسموح هنا', 'That file type is not allowed here'],
    type: ['نوع الملف مش مسموح', 'File type not allowed'],
    read: ['مش قادر أقرا الملف', 'Could not read the file']
  };
  const row = map[reason] || [String(reason), String(reason)];
  return ar ? row[0] : row[1];
}
