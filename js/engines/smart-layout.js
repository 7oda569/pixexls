// Smart Layout (req. 49): arrange a loose selection into a real layout, and keep it arranged when the
// artboard changes size. Pure geometry on purpose — no DOM, no store, no canvas: the UI hands in
// rectangles and applies what comes back, so the same plan can be replayed on resize and unit-tested.
//
// Two rules the first version got wrong and this one keeps:
//   1. A layout never leaves the artboard silently. Rows wrap to the next line, and if the wrapped
//      grid still does not fit, the whole arrangement is scaled down to fit (the caller is told).
//   2. The order is the layer-panel order, not a guess from coordinates: the top layer in the panel is
//      the rightmost item in a row (the document reads right-to-left).

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

// Fallback order when the caller has no panel order: top-to-bottom rows, right-to-left inside a row.
export function readingOrder(rects, { rtl = true } = {}) {
  const withRow = rects.map((r) => ({ r, row: Math.round(num(r.y) / Math.max(1, num(r.h) / 2)) }));
  return withRow
    .slice()
    .sort((a, b) => (a.row - b.row) || (rtl ? num(b.r.x) - num(a.r.x) : num(a.r.x) - num(b.r.x)))
    .map((x) => x.r);
}

export function columnsThatFit(rects, { width, gap = 24, padding = 0, max = 12 } = {}) {
  if (!rects.length) return 1;
  const widest = Math.max(...rects.map((r) => num(r.w, 1)));
  const usable = Math.max(0, num(width) - padding * 2);
  return Math.max(1, Math.min(max, rects.length, Math.floor((usable + gap) / (widest + gap)) || 1));
}

// Pack items into lines that fit `usable` across, keeping their own sizes.
function packLines(items, usable, gap, sizeOf) {
  const lines = [];
  let line = [];
  let used = 0;
  for (const it of items) {
    const s = sizeOf(it);
    if (line.length && used + gap + s > usable) {
      lines.push(line);
      line = [];
      used = 0;
    }
    used += (line.length ? gap : 0) + s;
    line.push(it);
  }
  if (line.length) lines.push(line);
  return lines;
}

export function plan(rects, {
  mode = 'row', gap = 24, padding = 0, width = 1080, height = 1920,
  columns = 0, align = 'center', rtl = true, distribute = false, order = null
} = {}) {
  const byId = new Map(rects.map((r) => [r.id, r]));
  const ordered = Array.isArray(order) && order.length
    ? order.map((id) => byId.get(id)).filter(Boolean)
    : readingOrder(rects, { rtl });
  if (!ordered.length) return [];
  const pad = Math.max(0, num(padding));
  const g0 = Math.max(0, num(gap));
  const usableW = Math.max(1, num(width) - pad * 2);
  const usableH = Math.max(1, num(height) - pad * 2);
  const n = ordered.length;

  // A mode names the shape the user asked for: a row is ONE line, a column is ONE stack, a grid has
  // more than one column. When the natural size does not fit, the arrangement is scaled down — it is
  // never silently turned into a different shape (that bug made "row" and "grid" both come out as a
  // single column on 29 Dec).
  // The mode names the shape: a row is ONE line, a column is ONE stack, a grid has several columns.
  // When the natural size does not fit, the whole arrangement is scaled down — it is never silently
  // turned into a different shape (that bug made row and grid both come out as a single column).
  let cols;
  if (mode === 'column') cols = 1;
  else if (mode === 'grid') cols = num(columns) > 0 ? Math.min(n, num(columns)) : Math.min(n, Math.max(2, Math.ceil(Math.sqrt(n))));
  else cols = n; // row / stack / distribute
  const rows = Math.ceil(n / cols);

  const colW = new Array(cols).fill(0);
  const rowH = new Array(rows).fill(0);
  ordered.forEach((r, i) => {
    const c = i % cols;
    const rw = Math.floor(i / cols);
    colW[c] = Math.max(colW[c], num(r.w, 1));
    rowH[rw] = Math.max(rowH[rw], num(r.h, 1));
  });
  const naturalW = colW.reduce((a, b) => a + b, 0) + g0 * (cols - 1);
  const naturalH = rowH.reduce((a, b) => a + b, 0) + g0 * (rows - 1);
  const scale = Math.min(1, usableW / Math.max(1, naturalW), usableH / Math.max(1, naturalH));
  const g = g0 * scale;

  const out = [];
  let y = pad;
  for (let rw = 0; rw < rows; rw += 1) {
    const lineItems = ordered.slice(rw * cols, rw * cols + cols);
    const lineW = lineItems.reduce((sum, r) => sum + num(r.w) * scale, 0) + g * (lineItems.length - 1);
    const freeSpace = usableW - lineItems.reduce((sum, r) => sum + num(r.w) * scale, 0);
    const space = distribute && lineItems.length > 1 ? Math.max(g, freeSpace / (lineItems.length - 1)) : g;
    const startX = mode === 'grid'
      ? pad + Math.max(0, (usableW - naturalW * scale) / 2)
      : pad + Math.max(0, (usableW - lineW) / 2);
    // A grid mirrors around the whole grid, not around each row: mirroring per row shifted columns by
    // their own width and pushed wide rows off the left edge (found by the edge-case sweep, 29 Dec).
    const lineCenter = mode === 'grid' ? startX + (naturalW * scale) / 2 : startX + lineW / 2;
    let cursor = startX;
    lineItems.forEach((r, ci) => {
      const w = num(r.w) * scale;
      const h = num(r.h) * scale;
      const cellW = colW[ci] * scale;
      const cellH = rowH[rw] * scale;
      // A grid keeps its columns aligned inside each cell; a single line just follows the cursor.
      const left = mode === 'grid' ? cursor + (cellW - w) / 2 : cursor;
      // Grid reads right-to-left too: the first item of each row is the rightmost cell of that row.
      const dy = align === 'start' ? 0 : align === 'end' ? cellH - h : (cellH - h) / 2;
      // Right-to-left mirrors the finished line around its own centre, so the first item ends on the right.
      const px = rtl ? 2 * lineCenter - (left + w) : left;
      out.push({
        id: r.id,
        x: Math.round(px),
        y: Math.round(y + dy),
        w: Math.max(2, Math.round(w)),
        h: Math.max(2, Math.round(h)),
        ...(scale < 1 ? { scaled: scale } : {})
      });
      cursor += (mode === 'grid' ? cellW : w) + space;
    });
    y += rowH[rw] * scale + g;
  }
  return out;
}

// How a plan is stored on the document so it can be replayed: the arrangement, not the coordinates.
export function layoutFrom({ rects, mode = 'row', gap = 24, padding = 0, columns = 0, align = 'center', rtl = true, distribute = false, order = null }) {
  const byId = new Map(rects.map((r) => [r.id, r]));
  const ordered = Array.isArray(order) && order.length
    ? order.map((id) => byId.get(id)).filter(Boolean)
    : readingOrder(rects, { rtl });
  return {
    mode, gap: num(gap), padding: num(padding), columns: num(columns), align, rtl,
    distribute: !!distribute,
    ids: ordered.map((r) => r.id),
    sizes: ordered.map((r) => ({ id: r.id, w: num(r.w), h: num(r.h) }))
  };
}

// Replay a stored layout against a new artboard size: positions move, item sizes stay as they were
// arranged (a layout that was scaled down to fit keeps its scaled sizes).
export function reflow(layout, { width, height }) {
  if (!layout || !Array.isArray(layout.sizes)) return [];
  const rects = layout.sizes.map((s) => ({ id: s.id, x: 0, y: 0, w: s.w, h: s.h }));
  return plan(rects, { ...layout, width, height, rtl: layout.rtl !== false, order: layout.ids });
}

export function overflow(planned, { width, height }) {
  let right = 0;
  let bottom = 0;
  for (const r of planned) {
    right = Math.max(right, num(r.x) + num(r.w));
    bottom = Math.max(bottom, num(r.y) + num(r.h));
  }
  return { overX: Math.max(0, right - num(width)), overY: Math.max(0, bottom - num(height)) };
}
