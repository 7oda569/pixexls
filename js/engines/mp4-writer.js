// A small MP4 writer: H.264 samples from WebCodecs into an ISO base-media file.
// Why it exists: the browser can encode H.264 (VideoEncoder) but cannot put it in an MP4 container,
// and the ffmpeg.wasm engine that used to do this cannot be loaded under our CSP (no third-party
// scripts). This writes ftyp + mdat + moov by hand — no download, no key, no dependency.
//
// One video track, one sample per chunk, sample times in the track's own timescale. That is all a
// phone, WhatsApp or a social feed needs to play the file.

const TE = new TextEncoder();

function box(type, ...parts) {
  const body = concat(parts);
  const out = new Uint8Array(8 + body.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, out.length);
  out.set(TE.encode(type), 4);
  out.set(body, 8);
  return out;
}

function u8(v) { return new Uint8Array([v & 255]); }
function u16(v) { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v); return b; }
function u32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0); return b; }
function i32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setInt32(0, v); return b; }
function fourcc(s) { return TE.encode(s); }

function concat(list) {
  const parts = list.filter(Boolean);
  let len = 0;
  for (const p of parts) len += p.length;
  const out = new Uint8Array(len);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

function fullBox(type, version, flags, ...parts) {
  const head = new Uint8Array(4);
  head[0] = version & 255;
  head[1] = (flags >> 16) & 255; head[2] = (flags >> 8) & 255; head[3] = flags & 255;
  return box(type, head, ...parts);
}

const MATRIX = concat([
  u32(0x00010000), u32(0), u32(0),
  u32(0), u32(0x00010000), u32(0),
  u32(0), u32(0), u32(0x40000000),
]);

/**
 * @param {object} opts
 * @param {number} opts.width   pixels
 * @param {number} opts.height  pixels
 * @param {number} opts.fps     frames per second the samples were captured at
 * @param {Array<{data: Uint8Array, key: boolean}>} opts.samples  H.264 in AVCC form
 * @param {Uint8Array} opts.avcC  the decoder configuration record from VideoEncoder
 */
export function buildMp4({ width, height, fps = 30, samples = [], avcC }) {
  if (!samples.length) throw new Error('no samples');
  if (!avcC || !avcC.length) throw new Error('no avcC');
  const timescale = 1000;
  const delta = Math.max(1, Math.round(timescale / Math.max(1, fps)));
  const durationMs = delta * samples.length;

  const ftyp = box('ftyp', fourcc('isom'), u32(512), fourcc('isom'), fourcc('iso2'), fourcc('avc1'), fourcc('mp41'));

  const mdatBody = concat(samples.map((s) => s.data));
  const mdat = box('mdat', mdatBody);

  // Where each sample starts inside the file: ftyp, then the mdat header, then the sample data.
  const dataStart = ftyp.length + 8;
  const offsets = [];
  let at = dataStart;
  for (const s of samples) { offsets.push(at); at += s.data.length; }

  const mvhd = fullBox('mvhd', 0, 0,
    u32(0), u32(0), u32(timescale), u32(durationMs),
    u32(0x00010000), u16(0x0100), u16(0), u32(0), u32(0),
    MATRIX, new Uint8Array(24), u32(2));

  const tkhd = fullBox('tkhd', 0, 3,
    u32(0), u32(0), u32(1), u32(0), u32(durationMs),
    u32(0), u32(0), u16(0), u16(0), u16(0), u16(0),
    MATRIX, u32(width << 16), u32(height << 16));

  const mdhd = fullBox('mdhd', 0, 0,
    u32(0), u32(0), u32(timescale), u32(durationMs), u16(0x55c4), u16(0));

  const hdlr = fullBox('hdlr', 0, 0, u32(0), fourcc('vide'), u32(0), u32(0), u32(0), TE.encode('VideoHandler\0'));

  const vmhd = fullBox('vmhd', 0, 1, u16(0), u16(0), u16(0), u16(0));
  const dinf = box('dinf', fullBox('dref', 0, 0, u32(1), fullBox('url ', 0, 1)));
  const avc1 = box('avc1',
    new Uint8Array(6), u16(1),            // reserved + data reference index
    u16(0), u16(0), u32(0), u32(0), u32(0), // pre_defined, reserved, pre_defined[3]
    u16(width), u16(height),
    u32(0x00480000), u32(0x00480000),     // 72 dpi
    u32(0), u16(1),                        // reserved, frame count
    new Uint8Array(32),                    // compressor name
    u16(0x0018), i32(-1),
    box('avcC', avcC));
  const stsd = fullBox('stsd', 0, 0, u32(1), avc1);

  const stts = fullBox('stts', 0, 0, u32(1), u32(samples.length), u32(delta));
  const stsc = fullBox('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1));
  const stsz = fullBox('stsz', 0, 0, u32(0), u32(samples.length), ...samples.map((s) => u32(s.data.length)));
  const stco = fullBox('stco', 0, 0, u32(offsets.length), ...offsets.map((o) => u32(o)));
  const keyIndexes = samples.map((s, i) => (s.key ? i + 1 : 0)).filter(Boolean);
  const stss = keyIndexes.length && keyIndexes.length < samples.length
    ? fullBox('stss', 0, 0, u32(keyIndexes.length), ...keyIndexes.map((i) => u32(i)))
    : null;

  const stbl = box('stbl', stsd, stts, stsc, stsz, stco, stss);
  const minf = box('minf', vmhd, dinf, stbl);
  const mdia = box('mdia', mdhd, hdlr, minf);
  const trak = box('trak', tkhd, mdia);
  const moov = box('moov', mvhd, trak);

  return new Blob([ftyp, mdat, moov], { type: 'video/mp4' });
}

// What the encoder hands us is a decoder configuration record with 4-byte length-prefixed NAL units
// (AVCC). An MP4 sample must be exactly that; Annex-B (start codes) would play as garbage.
export function looksLikeAvcc(sample) {
  if (!sample || sample.length < 5) return false;
  const len = (sample[0] << 24 | sample[1] << 16 | sample[2] << 8 | sample[3]) >>> 0;
  return len > 0 && len <= sample.length - 4;
}
