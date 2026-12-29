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
  const g = Math.max(0, num(gap));
  const usableW = Math.max(1, num(width) - pad * 2);
  const usableH = Math.max(1, num(height) - pad * 2);

  const place = (lines, horizontal) => {
    const out = [];
    let cross = pad;
    for (const line of lines) {
      const thickness = Math.max(...line.map((r) => (horizontal ? num(r.h, 1) : num(r.w, 1))));
      const total = line.reduce((s, r) => s + (horizontal ? num(r.w) : num(r.h)), 0);
      const space = distribute && line.length > 1
        ? Math.max(g, ((horizontal ? usableW : usableH) - total) / (line.length - 1))
        : g;
      let along = 0;
      for (const r of line) {
        const size = horizontal ? num(r.w) : num(r.h);
        const crossSize = horizontal ? num(r.h) : num(r.w);
        // right-to-left for horizontal lines: the first item sits at the right edge of the line
        const alongPos = horizontal
          ? (rtl ? pad + usableW - along - size : pad + along)
          : pad + along;
        const crossPos = align === 'start' ? cross
          : align === 'end' ? cross + thickness - crossSize
            : cross + (thickness - crossSize) / 2;
        out.push(horizontal
          ? { id: r.id, x: Math.round(alongPos), y: Math.round(crossPos), w: num(r.w), h: num(r.h) }
          : { id: r.id, x: Math.round(crossPos), y: Math.round(alongPos), w: num(r.w), h: num(r.h) });
        along += size + space;
      }
      cross += thickness + g;
    }
    return out;
  };

  let placed;
  if (mode === 'column') {
    placed = place(packLines(ordered, usableH, g, (r) => num(r.h, 1)), false);
  } else if (mode === 'grid') {
    const cols = Math.max(1, num(columns) || columnsThatFit(ordered, { width, gap: g, padding: pad }));
    const colW = [];
    const rowH = [];
    ordered.forEach((r, i) => {
      const c = i % cols;
      const rw = Math.floor(i / cols);
      colW[c] = Math.max(colW[c] || 0, num(r.w, 1));
      rowH[rw] = Math.max(rowH[rw] || 0, num(r.h, 1));
    });
    const gridW = colW.reduce((s, w) => s + w, 0) + g * (cols - 1);
    const startX = pad + Math.max(0, (usableW - gridW) / 2);
    placed = ordered.map((r, i) => {
      const c = i % cols;
      const rw = Math.floor(i / cols);
      let x = startX;
      for (let k = 0; k < c; k += 1) x += colW[k] + g;
      let y = pad;
      for (let k = 0; k < rw; k += 1) y += rowH[k] + g;
      const dx = (colW[c] - num(r.w)) / 2;
      return { id: r.id, x: Math.round(x + dx), y: Math.round(y), w: num(r.w), h: num(r.h) };
    });
  } else {
    // row / stack / distribute: wrap to as many lines as the width needs.
    placed = place(packLines(ordered, usableW, g, (r) => num(r.w, 1)), true);
  }

  // Last gate: if the arrangement still runs past the artboard, scale it down to fit. The caller is
  // told the factor, so nothing lands off-canvas without the user hearing about it.
  const over = overflow(placed, { width, height });
  if (over.overX > 0 || over.overY > 0) {
    const sx = over.overX > 0 ? usableW / (Math.max(...placed.map((r) => r.x + r.w)) - pad) : 1;
    const sy = over.overY > 0 ? usableH / (Math.max(...placed.map((r) => r.y + r.h)) - pad) : 1;
    const s = Math.min(1, sx, sy);
    if (s < 1 && s > 0) {
      placed = placed.map((r) => ({
        id: r.id,
        x: Math.round(pad + (r.x - pad) * s),
        y: Math.round(pad + (r.y - pad) * s),
        w: Math.max(2, Math.round(r.w * s)),
        h: Math.max(2, Math.round(r.h * s)),
        scaled: s
      }));
    }
  }
  return placed;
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
