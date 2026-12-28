// Smart layer detection — split a flat design into real layers, in the browser, with no model
// and no key. Everything here is a measurement: a background colour, a mask, a box, a fill ratio.
// Nothing claims to be the original layer; an extracted layer is an approximation and says so.

const DEFAULTS = {
  tolerance: 26,        // colour distance from the background before a pixel counts as content
  minAreaRatio: 0.002,  // specks smaller than this share of the canvas are noise, not elements
  maxElements: 24,
  maxSide: 512          // segmentation grid; bigger designs are sampled down, boxes map back
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function median(values) {
  if (!values.length) return 0;
  const s = values.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

const hexOf = (r, g, b) => `#${[r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`;

// The background is whatever surrounds the design: the border ring decides, and its own
// agreement decides how sure we are. A mostly transparent border means the background is nothing.
export function detectBackground(image) {
  const { width, height, data } = image;
  const r = [], g = [], b = [];
  let clear = 0;
  let ring = 0;
  const band = Math.max(1, Math.round(Math.min(width, height) * 0.02));
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const edge = x < band || y < band || x >= width - band || y >= height - band;
      if (!edge) continue;
      const o = (y * width + x) * 4;
      ring += 1;
      if (data[o + 3] < 12) { clear += 1; continue; }
      r.push(data[o]); g.push(data[o + 1]); b.push(data[o + 2]);
    }
  }
  if (!ring) return { hex: '#ffffff', rgb: [255, 255, 255], transparent: false, coverage: 0 };
  if (clear / ring > 0.6) return { hex: null, rgb: null, transparent: true, coverage: clear / ring };
  const rgb = [median(r), median(g), median(b)];
  let near = 0;
  for (let i = 0; i < r.length; i += 1) {
    const dr = r[i] - rgb[0], dg = g[i] - rgb[1], db = b[i] - rgb[2];
    if (dr * dr + dg * dg + db * db <= 26 * 26 * 3) near += 1;
  }
  return { hex: hexOf(...rgb), rgb, transparent: false, coverage: r.length ? near / r.length : 0 };
}

// Segment: background test → connected components on a bounded grid → shapes → text bands.
export function segmentImage(image, options = {}) {
  // Undefined options must not overwrite a default: `{ tolerance: undefined }` would turn the
  // colour test into NaN and silently find nothing.
  const cfg = { ...DEFAULTS };
  for (const [k, v] of Object.entries(options || {})) if (v !== undefined && v !== null) cfg[k] = v;
  const t0 = Date.now();
  const { width, height } = image;
  const step = Math.max(1, Math.ceil(Math.max(width, height) / cfg.maxSide));
  const gw = Math.max(1, Math.floor(width / step));
  const gh = Math.max(1, Math.floor(height / step));
  const bg = detectBackground(image);
  const data = image.data;
  const tol2 = cfg.tolerance * cfg.tolerance * 3;

  const fg = new Uint8Array(gw * gh);
  const labels = new Int32Array(gw * gh);
  const colour = new Array(gw * gh);
  for (let gy = 0; gy < gh; gy += 1) {
    for (let gx = 0; gx < gw; gx += 1) {
      const x = clamp(gx * step + (step >> 1), 0, width - 1);
      const y = clamp(gy * step + (step >> 1), 0, height - 1);
      const o = (y * width + x) * 4;
      const a = data[o + 3];
      const i = gy * gw + gx;
      if (a < 12) continue;
      let isFg = true;
      if (!bg.transparent) {
        const dr = data[o] - bg.rgb[0], dg = data[o + 1] - bg.rgb[1], db = data[o + 2] - bg.rgb[2];
        isFg = dr * dr + dg * dg + db * db > tol2;
      }
      if (!isFg) continue;
      fg[i] = 1;
      colour[i] = [data[o], data[o + 1], data[o + 2]];
    }
  }

  // 8-connected components, iterative so a 512² grid never blows the stack.
  const comps = [];
  const stack = new Int32Array(gw * gh);
  for (let start = 0; start < fg.length; start += 1) {
    if (!fg[start] || labels[start]) continue;
    const id = comps.length + 1;
    let sp = 0;
    stack[sp++] = start;
    labels[start] = id;
    let x0 = gw, y0 = gh, x1 = -1, y1 = -1, area = 0;
    const rSum = [0, 0, 0];
    while (sp) {
      const i = stack[--sp];
      const x = i % gw;
      const y = (i - x) / gw;
      area += 1;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
      const c = colour[i];
      if (c) { rSum[0] += c[0]; rSum[1] += c[1]; rSum[2] += c[2]; }
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= gh) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= gw) continue;
          const ni = ny * gw + nx;
          if (!fg[ni] || labels[ni]) continue;
          labels[ni] = id;
          stack[sp++] = ni;
        }
      }
    }
    comps.push({
      id, area,
      gx: x0, gy: y0, gw: x1 - x0 + 1, gh: y1 - y0 + 1,
      colour: hexOf(rSum[0] / area, rSum[1] / area, rSum[2] / area)
    });
  }

  const total = gw * gh;
  const minArea = Math.max(2, Math.round(total * cfg.minAreaRatio));
  const kept = comps.filter((c) => c.area >= minArea);

  // Text bands: letters are small, short and lined up. Grouping them is detection of a region,
  // not reading it — the characters themselves are not recognised.
  const small = kept.filter((c) => c.gh <= Math.max(2, gh * 0.12) && c.area < total * 0.02);
  const bands = [];
  for (const c of small.slice().sort((a, b) => a.gy - b.gy || a.gx - b.gx)) {
    const cy = c.gy + c.gh / 2;
    let band = bands.find((b) => Math.abs(b.cy - cy) <= Math.max(2, b.h * 0.5)
      && c.gx - b.x1 <= Math.max(3, b.h * 2) && c.gx >= b.x0 - Math.max(3, b.h * 2));
    if (!band) { band = { x0: c.gx, y0: c.gy, x1: c.gx + c.gw, y1: c.gy + c.gh, h: c.gh, cy, parts: [] }; bands.push(band); }
    band.parts.push(c.id);
    band.x0 = Math.min(band.x0, c.gx);
    band.y0 = Math.min(band.y0, c.gy);
    band.x1 = Math.max(band.x1, c.gx + c.gw);
    band.y1 = Math.max(band.y1, c.gy + c.gh);
    band.h = Math.max(band.h, c.gh);
  }
  const textBands = bands.filter((b) => b.parts.length >= 3);
  const inText = new Set();
  textBands.forEach((b) => b.parts.forEach((id) => inText.add(id)));

  const toDoc = (gx, gy, gwid, ghei) => {
    const x = Math.round(gx * step);
    const y = Math.round(gy * step);
    return {
      x: clamp(x, 0, width - 1),
      y: clamp(y, 0, height - 1),
      w: clamp(Math.round(gwid * step), 1, width - x),
      h: clamp(Math.round(ghei * step), 1, height - y)
    };
  };

  const elements = [];
  for (const b of textBands) {
    const box = toDoc(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    elements.push({
      kind: 'text-region',
      parts: b.parts.slice(),
      ...box,
      area: b.parts.reduce((s, id) => s + (comps[id - 1]?.area || 0), 0),
      fillRatio: 0,
      confidence: clamp(0.5 + b.parts.length * 0.03, 0.5, 0.8),
      colour: null,
      glyphs: b.parts.length
    });
  }

  for (const c of kept) {
    if (inText.has(c.id)) continue;
    const box = toDoc(c.gx, c.gy, c.gw, c.gh);
    const fillRatio = c.area / (c.gw * c.gh);
    // Ellipse test: how close the row widths are to a perfect ellipse of the same box.
    let ellErr = 0, rows = 0;
    if (c.gh >= 3 && c.gw >= 3) {
      for (let r = 0; r < c.gh; r += 1) {
        const t = ((r + 0.5) / c.gh) * 2 - 1;
        const expect = c.gw * Math.sqrt(Math.max(0, 1 - t * t));
        let first = -1, last = -1;
        for (let k = 0; k < c.gw; k += 1) {
          if (labels[(c.gy + r) * gw + (c.gx + k)] === c.id) { if (first < 0) first = k; last = k; }
        }
        if (first < 0) continue;
        ellErr += Math.abs((last - first + 1) - expect) / Math.max(1, c.gw);
        rows += 1;
      }
    }
    const ellScore = rows ? ellErr / rows : 1;
    const thin = Math.min(c.gw, c.gh) <= 2 || Math.max(c.gw, c.gh) / Math.max(1, Math.min(c.gw, c.gh)) >= 8;
    let kind = 'image';
    let confidence = clamp(0.45 + fillRatio * 0.4, 0.45, 0.9);
    if (thin) { kind = 'line'; confidence = 0.85; }
    else if (fillRatio >= 0.9) { kind = 'rect'; confidence = clamp(0.7 + fillRatio * 0.25, 0.7, 0.97); }
    else if (ellScore <= 0.18) { kind = 'ellipse'; confidence = clamp(0.95 - ellScore * 1.6, 0.55, 0.92); }
    elements.push({
      kind, parts: [c.id], ...box, area: c.area,
      fillRatio: Math.round(fillRatio * 100) / 100,
      confidence: Math.round(confidence * 100) / 100,
      colour: c.colour
    });
  }

  // Bigger things sit further back, so they go lower in the stack; the background goes lowest.
  elements.sort((a, b) => b.area - a.area);
  const limited = elements.slice(0, cfg.maxElements);
  limited.forEach((el, i) => { el.index = i + 1; });

  return {
    width, height, step, gw, gh,
    labels, background: bg, elements: limited,
    stats: {
      components: comps.length,
      kept: limited.length,
      dropped: comps.length - limited.length,
      textBands: textBands.length,
      grid: `${gw}x${gh}`,
      ms: Date.now() - t0
    }
  };
}

// Cut one element out of the source pixels: everything that is not part of it becomes transparent,
// and the crop keeps the element's original place on the canvas.
export function elementToDataUrl(image, seg, element) {
  const { data, width } = image;
  const { step, gw, labels } = seg;
  const parts = new Set(element.parts || []);
  const x0 = element.x, y0 = element.y;
  const w = element.w, h = element.h;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const out = ctx.createImageData(w, h);
  for (let y = 0; y < h; y += 1) {
    const sy = y0 + y;
    const gy = clamp(Math.floor(sy / step), 0, seg.gh - 1);
    for (let x = 0; x < w; x += 1) {
      const sx = x0 + x;
      const gx = clamp(Math.floor(sx / step), 0, gw - 1);
      const label = labels[gy * gw + gx];
      const so = (sy * width + sx) * 4;
      const alpha = data[so + 3];
      const o = (y * w + x) * 4;
      if (!parts.has(label) || alpha < 12) { out.data[o + 3] = 0; continue; }
      out.data[o] = data[so];
      out.data[o + 1] = data[so + 1];
      out.data[o + 2] = data[so + 2];
      out.data[o + 3] = alpha;
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas.toDataURL('image/png');
}

// The background layer: every pixel the segmentation called background, at the same coordinates.
export function backgroundToDataUrl(image, seg) {
  const { data, width, height } = image;
  const { step, gw, gh, labels } = seg;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  const out = ctx.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    const gy = clamp(Math.floor(y / step), 0, gh - 1);
    for (let x = 0; x < width; x += 1) {
      const gx = clamp(Math.floor(x / step), 0, gw - 1);
      const so = (y * width + x) * 4;
      const o = so;
      if (labels[gy * gw + gx]) { out.data[o + 3] = 0; continue; }
      out.data[o] = data[so];
      out.data[o + 1] = data[so + 1];
      out.data[o + 2] = data[so + 2];
      out.data[o + 3] = data[so + 3];
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas.toDataURL('image/png');
}

// A small map of the detection: each element drawn as a filled box in its own colour, so the
// panel can show what was found without touching the document.
export function detectionMapDataUrl(seg, { max = 260 } = {}) {
  const ratio = Math.min(max / seg.width, max / seg.height, 1);
  const w = Math.max(1, Math.round(seg.width * ratio));
  const h = Math.max(1, Math.round(seg.height * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = seg.background.transparent ? '#0b0b12' : seg.background.hex;
  ctx.fillRect(0, 0, w, h);
  const palette = ['#7c5cff', '#22c1a5', '#f4a33b', '#ef5da8', '#3b9dff', '#c9d92b'];
  seg.elements.forEach((el, i) => {
    ctx.fillStyle = palette[i % palette.length];
    ctx.globalAlpha = 0.55;
    ctx.fillRect(el.x * ratio, el.y * ratio, Math.max(1, el.w * ratio), Math.max(1, el.h * ratio));
    ctx.globalAlpha = 1;
    ctx.strokeStyle = palette[i % palette.length];
    ctx.lineWidth = 1;
    ctx.strokeRect(el.x * ratio + 0.5, el.y * ratio + 0.5, Math.max(1, el.w * ratio - 1), Math.max(1, el.h * ratio - 1));
  });
  return canvas.toDataURL('image/png');
}

// How much of the design the detection actually accounted for — the honest coverage number.
export function coverageOf(seg) {
  const total = seg.gw * seg.gh;
  let covered = 0;
  for (let i = 0; i < seg.labels.length; i += 1) if (seg.labels[i]) covered += 1;
  return total ? Math.round((covered / total) * 1000) / 10 : 0;
}
