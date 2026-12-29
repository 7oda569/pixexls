// Share links — the whole design travels inside the URL hash, no server (req. 36).
// Honest limits: a link is only as long as the browser keeps it, so big documents
// (many images) get a warning and a file export instead of a silent broken link.
import { modelDoc, validateDocument, makeId } from './document-engine.js';

export const HASH_PREFIX = '#d=';
const CODEC_RAW = 'r';
const CODEC_DEFLATE = 'z';

// Longest URL that still works reliably across browsers, mail clients and chat apps.
export const SAFE_URL_LENGTH = 12000;

function toBase64Url(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function squeeze(bytes) {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

async function expand(bytes) {
  if (typeof DecompressionStream !== 'function') throw new Error('no inflate');
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Document -> compact payload string (codec letter + base64url bytes).
export async function encodeDoc(doc) {
  const json = JSON.stringify(modelDoc(doc));
  const raw = new TextEncoder().encode(json);
  const packed = await squeeze(raw);
  if (packed && packed.length < raw.length) return CODEC_DEFLATE + toBase64Url(packed);
  return CODEC_RAW + toBase64Url(raw);
}

export async function decodeDoc(payload) {
  if (typeof payload !== 'string' || payload.length < 2) throw new Error('empty payload');
  const codec = payload[0];
  const bytes = fromBase64Url(payload.slice(1));
  let jsonBytes;
  if (codec === CODEC_DEFLATE) jsonBytes = await expand(bytes);
  else if (codec === CODEC_RAW) jsonBytes = bytes;
  else throw new Error('unknown codec');
  const data = JSON.parse(new TextDecoder().decode(jsonBytes));
  const doc = validateDocument(data);
  // A shared design always lands as its own project so it never overwrites the
  // viewer's current work or the sender's copy.
  doc.id = makeId('doc');
  return doc;
}

// The same codec, for any JSON payload (settings use it so a phone can pick up shortcuts
// and plugins from a link instead of a file).
export async function encodeJsonPayload(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  const packed = await squeeze(raw);
  if (packed && packed.length < raw.length) return CODEC_DEFLATE + toBase64Url(packed);
  return CODEC_RAW + toBase64Url(raw);
}

export async function decodeJsonPayload(payload) {
  if (typeof payload !== 'string' || payload.length < 2) throw new Error('empty payload');
  const codec = payload[0];
  const bytes = fromBase64Url(payload.slice(1));
  let jsonBytes;
  if (codec === CODEC_DEFLATE) jsonBytes = await expand(bytes);
  else if (codec === CODEC_RAW) jsonBytes = bytes;
  else throw new Error('unknown codec');
  return JSON.parse(new TextDecoder().decode(jsonBytes));
}

// Full link for a document, plus what the sender needs to know about its size.
export async function buildShareLink(doc, baseUrl = location.href) {
  const payload = await encodeDoc(doc);
  const base = String(baseUrl).split('#')[0];
  const url = `${base}${HASH_PREFIX}${payload}`;
  return { url, length: url.length, tooLong: url.length > SAFE_URL_LENGTH };
}

// The payload of an incoming share link, or null.
export function payloadFromHash(hash = location.hash) {
  const h = String(hash || '');
  if (!h.startsWith(HASH_PREFIX)) return null;
  const payload = h.slice(HASH_PREFIX.length);
  return payload.length > 1 ? payload : null;
}
