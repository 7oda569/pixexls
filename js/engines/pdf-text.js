// Vector Arabic text in a PDF — real glyphs, a real embedded font, and a ToUnicode map so the
// text can be selected, searched and copied back out. HarfBuzz (wasm, local) does the shaping:
// joining, ligatures, marks and kashida. Nothing here needs a key, a server or a CDN.
const HB = new URL('../../vendor/harfbuzz/', import.meta.url).href;
// The shipped font is Amiri subset offline with pyftsubset: Arabic + Latin + digits + the
// punctuation a design needs, with the shaping features Arabic relies on kept (421KB -> 228KB).
const FONT_URL = new URL('../../vendor/fonts/Amiri-Arabic.ttf', import.meta.url).href;

let shaperPromise = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = () => res();
    el.onerror = () => rej(new Error(`script ${src}`));
    document.head.appendChild(el);
  });
}

// A minimal TrueType reader: the PDF font descriptor needs real numbers, not guesses.
function readFontTables(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  const numTables = dv.getUint16(4);
  const tables = {};
  for (let i = 0; i < numTables; i += 1) {
    const rec = 12 + i * 16;
    tables[tag(rec)] = { offset: dv.getUint32(rec + 8), length: dv.getUint32(rec + 12) };
  }
  const out = { unitsPerEm: 1000, xMin: 0, yMin: 0, xMax: 1000, yMax: 1000, ascender: 800, descender: -200, capHeight: 700, numGlyphs: 0 };
  const head = tables.head;
  if (head) {
    out.unitsPerEm = dv.getUint16(head.offset + 18) || 1000;
    out.xMin = dv.getInt16(head.offset + 36);
    out.yMin = dv.getInt16(head.offset + 38);
    out.xMax = dv.getInt16(head.offset + 40);
    out.yMax = dv.getInt16(head.offset + 42);
  }
  const hhea = tables.hhea;
  if (hhea) {
    out.ascender = dv.getInt16(hhea.offset + 4);
    out.descender = dv.getInt16(hhea.offset + 6);
  }
  const maxp = tables.maxp;
  if (maxp) out.numGlyphs = dv.getUint16(maxp.offset + 4);
  const os2 = tables['OS/2'];
  if (os2) {
    const cap = dv.getInt16(os2.offset + 88);
    if (Number.isFinite(cap) && cap > 0) out.capHeight = cap;
  }
  return out;
}

export async function ensureShaper() {
  if (shaperPromise) return shaperPromise;
  shaperPromise = (async () => {
    if (!window.hbjs) await loadScript(`${HB}hbjs.js`);
    if (!window.createHarfBuzz) await loadScript(`${HB}hb.js`);
    const instance = await window.createHarfBuzz({ locateFile: (f) => `${HB}${f}` });
    const hb = window.hbjs(instance);
    const bytes = new Uint8Array(await (await fetch(FONT_URL)).arrayBuffer());
    const blob = hb.createBlob(bytes);
    const face = hb.createFace(blob, 0);
    const font = hb.createFont(face);
    const metrics = readFontTables(bytes);
    font.setScale(metrics.unitsPerEm, metrics.unitsPerEm);
    return { hb, face, font, bytes, metrics };
  })();
  return shaperPromise;
}

// Shape one run and hand back glyph ids with the characters each one stands for.
export async function shapeText(text, { size = 24 } = {}) {
  const { hb, font, metrics } = await ensureShaper();
  const buf = hb.createBuffer();
  buf.addText(String(text));
  buf.guessSegmentProperties();
  hb.shape(font, buf);
  const raw = buf.json();
  buf.destroy();
  const upem = metrics.unitsPerEm;
  const clusters = [...new Set(raw.map((g) => g.cl))].sort((a, b) => a - b);
  const MARK = /^[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]+$/;
  // Combining marks belong to the letter they sit on: keep them in that letter's entry, so the
  // extracted text is «مُحَمَّد» and not a pile of loose marks in the wrong order.
  const clusterText = new Map();
  let last = null;
  for (const cl of clusters) {
    const at = clusters.indexOf(cl);
    const end = at + 1 < clusters.length ? clusters[at + 1] : String(text).length;
    const piece = String(text).slice(cl, end);
    if (MARK.test(piece) && last) {
      clusterText.set(last, clusterText.get(last) + piece);
      clusterText.set(cl, '');
    } else {
      clusterText.set(cl, piece);
      last = cl;
    }
  }
  const charsFor = (cl) => clusterText.get(cl) || '';
  const scale = size / upem;
  let x = 0;
  const seenCluster = new Set();
  const glyphs = raw.map((g) => {
    const advance = (g.ax || 0) * scale;
    // A base letter and its marks share one cluster: the characters belong to the first glyph of
    // the cluster, otherwise every mark would repeat the whole word in the extracted text.
    const first = !seenCluster.has(g.cl);
    seenCluster.add(g.cl);
    const item = { gid: g.g || 0, x, advance, cluster: g.cl, chars: first ? charsFor(g.cl) : '' };
    x += advance;
    return item;
  });
  return {
    glyphs,
    width: x,
    ascent: (metrics.ascender * scale),
    descent: (metrics.descender * scale),
    size,
    upem
  };
}

// The font is 422KB raw and the same bytes every time: Flate takes a big bite out of that
// without touching the glyph data (a real subset is the next step, not this one).
async function deflate(bytes) {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (err) {
    return null;
  }
}

const hex4 = (n) => n.toString(16).padStart(4, '0').toUpperCase();
const utf16Hex = (str) => [...str].map((ch) => ch.codePointAt(0)).map((cp) => {
  if (cp > 0xFFFF) {
    const v = cp - 0x10000;
    return hex4(0xD800 + (v >> 10)) + hex4(0xDC00 + (v & 0x3FF));
  }
  return hex4(cp);
}).join('');

function toUnicodeCMap(map, fontName) {
  const entries = [...map.entries()].sort((a, b) => a[0] - b[0]);
  const lines = [];
  for (let i = 0; i < entries.length; i += 100) {
    const chunk = entries.slice(i, i + 100);
    lines.push(`${chunk.length} beginbfchar`);
    for (const [gid, chars] of chunk) lines.push(`<${hex4(gid)}> <${utf16Hex(chars)}>`);
    lines.push('endbfchar');
  }
  return `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CMapName /${fontName}-ToUnicode def
/CMapType 2 def
1 begincodespacerange
<0000> <FFFF>
endcodespacerange
${lines.join('\n')}
endcmap
CMapName currentdict /CMap defineresource pop
end
end`;
}

// Build a PDF whose pages draw real text. `pages` = [{ width, height, runs: [{ text, x, y, size, color }] }]
export async function buildTextPdf(pages) {
  const { bytes: fontBytesRaw, metrics } = await ensureShaper();
  const fontPacked = await deflate(fontBytesRaw);
  const fontBytes = fontPacked || fontBytesRaw;
  const usedGlyphs = new Map();   // gid -> characters
  const widths = new Map();       // gid -> advance in 1000/em
  const shapedPages = [];

  for (const page of pages) {
    const runs = [];
    for (const run of page.runs || []) {
      const size = run.size || 24;
      const shaped = await shapeText(run.text, { size });
      for (const g of shaped.glyphs) {
        if (!usedGlyphs.has(g.gid) && g.chars) usedGlyphs.set(g.gid, g.chars);
        // PDF widths live in 1/1000 em, so the advance is normalised back out of the point size.
        if (!widths.has(g.gid)) widths.set(g.gid, Math.round((g.advance / size) * 1000));
      }
      runs.push({ ...run, shaped });
    }
    shapedPages.push({ ...page, runs });
  }

  const enc = new TextEncoder();
  const chunks = [];
  let length = 0;
  const push = (s) => { const b = typeof s === 'string' ? enc.encode(s) : s; chunks.push(b); length += b.length; };
  const offsets = [0];
  const startObj = () => { offsets.push(length); };
  const objects = [];
  const obj = (body) => { objects.push(body); return objects.length; };

  const widthEntries = [...widths.entries()].sort((a, b) => a[0] - b[0])
    .map(([gid, w]) => `${gid} [${w}]`).join(' ');
  const cmap = toUnicodeCMap(usedGlyphs, 'Amiri');

  const contentFor = (page, bg) => {
    const parts = [];
    if (bg) parts.push(`q ${page.width} 0 0 ${page.height} 0 0 cm /Im0 Do Q`);
    parts.push('BT');
    for (const run of page.runs) {
      const size = run.size || 24;
      parts.push(`/F1 ${size} Tf`);
      const [r, g, b] = run.color || [0, 0, 0];
      parts.push(`${r} ${g} ${b} rg`);
      // Every glyph is placed explicitly, so the order of the Tj operators is free: emitting them
      // in logical (cluster) order makes copy/paste and pdftotext read the sentence the right way
      // round, while the positions keep the visual order on the page.
      const order = [...run.shaped.glyphs].sort((a, b) => a.cluster - b.cluster);
      for (const glyph of order) {
        const x = run.x + glyph.x;
        const y = page.height - run.y;
        parts.push(`1 0 0 1 ${x.toFixed(3)} ${y.toFixed(3)} Tm <${hex4(glyph.gid)}> Tj`);
      }
    }
    parts.push('ET');
    return parts.join('\n');
  };

  // Fixed objects: 1 catalog, 2 pages tree, 3 Type0 font, 4 CIDFont, 5 descriptor,
  // 6 font file, 7 ToUnicode. Then three per page: content stream, page, background image.
  obj('<< /Type /Catalog /Pages 2 0 R >>');
  obj('<< /Type /Pages /Count PAGECOUNT /Kids [KIDS] >>');
  obj('<< /Type /Font /Subtype /Type0 /BaseFont /Amiri /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 7 0 R >>');
  obj(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Amiri /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 5 0 R /DW 1000 /W [${widthEntries}] /CIDToGIDMap /Identity >>`);
  obj(`<< /Type /FontDescriptor /FontName /Amiri /Flags 4 /FontBBox [${metrics.xMin} ${metrics.yMin} ${metrics.xMax} ${metrics.yMax}] /ItalicAngle 0 /Ascent ${metrics.ascender} /Descent ${metrics.descender} /CapHeight ${metrics.capHeight} /StemV 80 /FontFile2 6 0 R >>`);
  obj(`<< /Length ${fontBytes.length} /Length1 ${fontBytesRaw.length}${fontPacked ? ' /Filter /FlateDecode' : ''} >>\nstream\nFONTBYTES\nendstream`);
  obj(`<< /Length ${enc.encode(cmap).length} >>\nstream\n${cmap}\nendstream`);

  const kids = [];
  const bgQueue = [];
  for (const page of shapedPages) {
    const bg = page.background && page.background.jpeg ? page.background : null;
    const contentId = objects.length + 1;
    const content = contentFor(page, bg);
    obj(`<< /Length ${enc.encode(content).length} >>\nstream\n${content}\nendstream`);
    const pageId = objects.length + 1;
    const imageId = bg ? pageId + 1 : null;
    obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /Font << /F1 3 0 R >>${bg ? ` /XObject << /Im0 ${imageId} 0 R >>` : ''} >> /Contents ${contentId} 0 R >>`);
    if (bg) { bgQueue.push(bg.jpeg); obj(`<< /Type /XObject /Subtype /Image /Width ${bg.pxW} /Height ${bg.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bg.jpeg.length} >>\nstream\nJPEGBYTES\nendstream`); }
    kids.push(pageId);
  }
  objects[1] = `<< /Type /Pages /Count ${shapedPages.length} /Kids [${kids.map((n) => `${n} 0 R`).join(' ')}] >>`;

  push('%PDF-1.7\n%\u00E2\u00E3\u00CF\u00D3\n');
  const xref = [0];
  objects.forEach((body, i) => {
    xref.push(length);
    push(`${i + 1} 0 obj\n`);
    if (body.includes('FONTBYTES')) {
      const [before, after] = body.split('FONTBYTES');
      push(before); push(fontBytes); push(after);
    } else if (body.includes('JPEGBYTES')) {
      const [before, after] = body.split('JPEGBYTES');
      push(before); push(bgQueue.shift()); push(after);
    } else {
      push(body);
    }
    push('\nendobj\n');
  });
  const xrefAt = length;
  push(`xref\n0 ${objects.length + 1}\n`);
  push('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i += 1) push(`${String(xref[i]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

  const total = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) { total.set(c, at); at += c.length; }
  return total;
}
