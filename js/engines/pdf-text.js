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
  const { bytes: fontBytesFull, metrics } = await ensureShaper();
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

  // Now that every page is shaped, keep only the glyphs this document actually draws.
  const fontBytesRaw = subsetFont(fontBytesFull, [...usedGlyphs.keys()]) || fontBytesFull;
  const fontPacked = await deflate(fontBytesRaw);
  const fontBytes = fontPacked || fontBytesRaw;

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
      // in logical order makes copy/paste and pdftotext read the sentence the right way round,
      // while the positions keep the visual order on the page.
      //
      // Script segments are emitted in logical order. A mixed Arabic/Latin line still comes back
      // with the Arabic reversed from poppler, because it decides direction per line and the line
      // starts with Latin; tried a hairline y offset per segment (0.02pt and 0.6pt) and poppler
      // still merged them into one line. That case is documented, not solved.
      const src = String(run.text || '');
      const scriptOf = (ch) => (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(ch) ? 'ar'
        : (/[A-Za-z]/.test(ch) ? 'lat' : 'num'));
      const clusterScript = new Map();
      let lastScript = null;
      let segment = 0;
      for (const glyph of [...run.shaped.glyphs].sort((a, b) => a.cluster - b.cluster)) {
        const ch = src.slice(glyph.cluster, glyph.cluster + 1);
        const sc = scriptOf(ch || ' ');
        if (!clusterScript.has(glyph.cluster)) {
          if (lastScript !== null && sc !== lastScript && sc !== 'num' && lastScript !== 'num') segment += 1;
          clusterScript.set(glyph.cluster, segment);
          lastScript = sc;
        }
      }
      const order = [...run.shaped.glyphs].sort((a, b) => {
        const sa = clusterScript.get(a.cluster) || 0;
        const sb = clusterScript.get(b.cluster) || 0;
        return sa === sb ? a.cluster - b.cluster : sa - sb;
      });
      // Alignment is applied here because the run's real width is only known after shaping.
      const boxW = Number(run.boxW) || 0;
      const align = String(run.align || '');
      let shift = 0;
      if (boxW > 0) {
        if (align === 'center') shift = (boxW - run.shaped.width) / 2;
        else if (align === 'right' || align === 'end') shift = boxW - run.shaped.width;
      }
      for (const glyph of order) {
        const x = run.x + shift + glyph.x;
        const seg = clusterScript.get(glyph.cluster) || 0;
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

// ---------- subsetting the embedded font ----------
// The PDF only ever draws glyphs that already went through shaping, so the file does not need the
// other outlines, nor the GSUB/GPOS tables that did the shaping. Keeping the glyph *indices* and
// emptying the rest means CIDToGIDMap stays /Identity and nothing else in the file changes.
function tableList(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  const n = dv.getUint16(4);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const rec = 12 + i * 16;
    out.push({ tag: tag(rec), checksum: dv.getUint32(rec + 4), offset: dv.getUint32(rec + 8), length: dv.getUint32(rec + 12) });
  }
  return out;
}

function checksum(bytes) {
  let sum = 0;
  const padded = bytes.length % 4 === 0 ? bytes : (() => {
    const p = new Uint8Array(bytes.length + (4 - (bytes.length % 4)));
    p.set(bytes); return p;
  })();
  for (let i = 0; i < padded.length; i += 4) {
    sum = (sum + ((padded[i] << 24) >>> 0) + (padded[i + 1] << 16) + (padded[i + 2] << 8) + padded[i + 3]) >>> 0;
  }
  return sum >>> 0;
}

export function subsetFont(bytes, usedGids) {
  try {
    const tables = tableList(bytes);
    const find = (tag) => tables.find((t) => t.tag === tag);
    const head = find('head');
    const loca = find('loca');
    const glyf = find('glyf');
    const maxp = find('maxp');
    if (!head || !loca || !glyf || !maxp) return null;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const numGlyphs = dv.getUint16(maxp.offset + 4);
    const longLoca = dv.getInt16(head.offset + 50) !== 0;
    const locaAt = (i) => (longLoca ? dv.getUint32(loca.offset + i * 4) : dv.getUint16(loca.offset + i * 2) * 2);

    const keep = new Set([0, ...usedGids.filter((g) => g >= 0 && g < numGlyphs)]);

    // Arabic glyphs are mostly composites: a base letter plus its dots and marks. Emptying a
    // component would leave the composite drawing nothing, so every referenced component is kept
    // too — and components can reference components, hence the loop.
    const componentsOf = (gid) => {
      const start = locaAt(gid);
      const end = locaAt(gid + 1);
      if (end <= start) return [];
      const base = glyf.offset + start;
      const contours = dv.getInt16(base);
      if (contours >= 0) return [];
      const out = [];
      let at = base + 10;
      for (let guard = 0; guard < 64; guard += 1) {
        const flags = dv.getUint16(at);
        const index = dv.getUint16(at + 2);
        out.push(index);
        let step = 4;
        step += (flags & 0x0001) ? 4 : 2;              // args as words or bytes
        if (flags & 0x0008) step += 2;                 // one scale
        else if (flags & 0x0040) step += 4;            // x/y scale
        else if (flags & 0x0080) step += 8;            // two by two
        at += step;
        if (!(flags & 0x0020)) break;                  // more components
        if (at > glyf.offset + glyf.length) break;
      }
      return out;
    };
    for (let pass = 0; pass < 8; pass += 1) {
      let added = 0;
      for (const gid of [...keep]) {
        for (const comp of componentsOf(gid)) {
          if (!keep.has(comp)) { keep.add(comp); added += 1; }
        }
      }
      if (!added) break;
    }
    // Rebuild glyf with only the kept outlines, in index order, and a long loca to match.
    const pieces = [];
    const newLoca = new Uint32Array(numGlyphs + 1);
    let at = 0;
    for (let gid = 0; gid < numGlyphs; gid += 1) {
      newLoca[gid] = at;
      if (!keep.has(gid)) continue;
      const start = locaAt(gid);
      const end = locaAt(gid + 1);
      if (end > start) {
        const slice = bytes.subarray(glyf.offset + start, glyf.offset + end);
        pieces.push(slice);
        at += slice.length;
        while (at % 4 !== 0) { pieces.push(new Uint8Array([0])); at += 1; }
      }
    }
    newLoca[numGlyphs] = at;
    const newGlyf = new Uint8Array(at);
    let cursor = 0;
    for (const piece of pieces) { newGlyf.set(piece, cursor); cursor += piece.length; }
    const newLocaBytes = new Uint8Array((numGlyphs + 1) * 4);
    const ldv = new DataView(newLocaBytes.buffer);
    for (let i = 0; i <= numGlyphs; i += 1) ldv.setUint32(i * 4, newLoca[i]);

    // head must say "long loca" now, and its checksum adjustment is recomputed at the end.
    const newHead = Uint8Array.from(bytes.subarray(head.offset, head.offset + head.length));
    new DataView(newHead.buffer).setInt16(50, 1);
    new DataView(newHead.buffer).setUint32(8, 0);

    const wanted = [
      { tag: 'head', data: newHead },
      { tag: 'hhea', data: Uint8Array.from(bytes.subarray(find('hhea').offset, find('hhea').offset + find('hhea').length)) },
      { tag: 'maxp', data: Uint8Array.from(bytes.subarray(maxp.offset, maxp.offset + maxp.length)) },
      { tag: 'hmtx', data: Uint8Array.from(bytes.subarray(find('hmtx').offset, find('hmtx').offset + find('hmtx').length)) },
      { tag: 'loca', data: newLocaBytes },
      { tag: 'glyf', data: newGlyf }
    ].filter((t) => t.data && t.data.length);

    const numTables = wanted.length;
    let offset = 12 + numTables * 16;
    const parts = [];
    const records = [];
    for (const t of wanted) {
      const padded = t.data.length % 4 === 0 ? t.data : (() => {
        const p = new Uint8Array(t.data.length + (4 - (t.data.length % 4)));
        p.set(t.data); return p;
      })();
      records.push({ tag: t.tag, checksum: checksum(t.data), offset, length: t.data.length });
      parts.push(padded);
      offset += padded.length;
    }
    const out = new Uint8Array(offset);
    const odv = new DataView(out.buffer);
    odv.setUint32(0, 0x00010000);
    odv.setUint16(4, numTables);
    let pow = 1, log = 0;
    while (pow * 2 <= numTables) { pow *= 2; log += 1; }
    odv.setUint16(6, pow * 16);
    odv.setUint16(8, log);
    odv.setUint16(10, numTables * 16 - pow * 16);
    records.forEach((r, i) => {
      const rec = 12 + i * 16;
      for (let k = 0; k < 4; k += 1) out[rec + k] = r.tag.charCodeAt(k);
      odv.setUint32(rec + 4, r.checksum);
      odv.setUint32(rec + 8, r.offset);
      odv.setUint32(rec + 12, r.length);
    });
    let at2 = 12 + numTables * 16;
    for (const p of parts) { out.set(p, at2); at2 += p.length; }
    // The whole-font checksum adjustment lives in head; the PDF reader does not verify it, but a
    // correct value costs nothing.
    const total = checksum(out);
    const headRec = records.find((r) => r.tag === 'head');
    new DataView(out.buffer).setUint32(headRec.offset + 8, (0xB1B0AFBA - total) >>> 0);
    return out;
  } catch (err) {
    return null;
  }
}
