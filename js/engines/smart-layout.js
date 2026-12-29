// Smart Layout (req. 49): arrange a loose selection into a real layout, and keep it arranged when the
// artboard changes size. Pure geometry on purpose — no DOM, no store, no canvas: the UI hands in
// rectangles and applies what comes back, so the same plan can be replayed on resize and unit-tested.
//
// Reading order is the order the eye sees, not the z-order: top-to-bottom rows, right-to-left inside a
// row when the document is Arabic. That matters here because the whole editor is Arabic-first.

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

export function readingOrder(rects, { rtl = true } = {}) {
  const withRow = rects.map((r) => ({ r, row: Math.round(num(r.y) / Math.max(1, num(r.h) / 2)) }));
  return withRow
    .slice()
    .sort((a, b) => (a.row - b.row) || (rtl ? num(b.r.x) - num(a.r.x) : num(a.r.x) - num(b.r.x)))
    .map((x) => x.r);
}

// Columns that fit the width when the caller does not pick a count. Uses the widest item, so a plan
// never produces a row that overflows the artboard.
export function columnsThatFit(rects, { width, gap = 24, padding = 0, max = 12 } = {}) {
  if (!rects.length) return 1;
  const widest = Math.max(...rects.map((r) => num(r.w, 1)));
  const usable = Math.max(0, num(width) - padding * 2);
  return Math.max(1, Math.min(max, rects.length, Math.floor((usable + gap) / (widest + gap)) || 1));
}

function bandSize(rects, mode) {
  if (mode === 'row') return Math.max(...rects.map((r) => num(r.h, 1)));
  return Math.max(...rects.map((r) => num(r.w, 1)));
}

// Plan an arrangement. Returns new rects in reading order; the caller applies them.
// mode: 'row' | 'column' | 'grid' | 'stack' (row but with equal gaps that fill the width).
export function plan(rects, {
  mode = 'row', gap = 24, padding = 0, width = 1080, height = 1920,
  columns = 0, align = 'center', rtl = true, distribute = false
} = {}) {
  const ordered = readingOrder(rects, { rtl });
  if (!ordered.length) return [];
  const pad = num(padding);
  const g = Math.max(0, num(gap));

  if (mode === 'column') {
    const bandW = Math.max(...ordered.map((r) => num(r.w, 1)));
    let y = pad;
    return ordered.map((r) => {
      const x = align === 'start' ? pad : align === 'end' ? pad + bandW - num(r.w) : pad + (bandW - num(r.w)) / 2;
      const out = { id: r.id, x: Math.round(x), y: Math.round(y), w: num(r.w), h: num(r.h) };
      y += num(r.h) + g;
      return out;
    });
  }

  const cols = mode === 'row' || mode === 'stack'
    ? ordered.length
    : Math.max(1, num(columns) || columnsThatFit(ordered, { width, gap: g, padding: pad }));

  if (cols >= ordered.length) {
    const totalW = ordered.reduce((s, r) => s + num(r.w), 0);
    const space = distribute || mode === 'stack'
      ? Math.max(g, (num(width) - pad * 2 - totalW) / Math.max(1, ordered.length - 1))
      : g;
    const bandH = bandSize(ordered, 'row');
    let x = pad;
    return ordered.map((r) => {
      const y = align === 'start' ? pad : align === 'end' ? pad + bandH - num(r.h) : pad + (bandH - num(r.h)) / 2;
      const out = { id: r.id, x: Math.round(x), y: Math.round(y), w: num(r.w), h: num(r.h) };
      x += num(r.w) + space;
      return out;
    });
  }

  // Grid: column widths are per-column maxima, so nothing overlaps and columns line up. When the
  // requested column count does not fit the artboard, fewer columns are used rather than pushing
  // artwork off the edge — a resize replays the layout, and it must still land inside the canvas.
  const usable = Math.max(0, num(width) - pad * 2);
  let colsFit = cols;
  let colW = [];
  let rowH = [];
  const measure = (n) => {
    colW = []; rowH = [];
    ordered.forEach((r, i) => {
      const c = i % n;
      const rw = Math.floor(i / n);
      colW[c] = Math.max(colW[c] || 0, num(r.w, 1));
      rowH[rw] = Math.max(rowH[rw] || 0, num(r.h, 1));
    });
    return colW.reduce((acc, w) => acc + w, 0) + g * (n - 1);
  };
  let gridW = measure(colsFit);
  while (gridW > usable && colsFit > 1) {
    colsFit -= 1;
    gridW = measure(colsFit);
  }
  const startX = pad + (align === 'center' ? Math.max(0, (usable - gridW) / 2) : 0);
  return ordered.map((r, i) => {
    const c = i % colsFit;
    const rw = Math.floor(i / colsFit);
    let x = startX;
    for (let k = 0; k < c; k += 1) x += colW[k] + g;
    let y = pad;
    for (let k = 0; k < rw; k += 1) y += rowH[k] + g;
    const dx = align === 'start' ? 0 : align === 'end' ? colW[c] - num(r.w) : (colW[c] - num(r.w)) / 2;
    return { id: r.id, x: Math.round(x + dx), y: Math.round(y), w: num(r.w), h: num(r.h) };
  });
}

// How a plan is stored on the document so it can be replayed: the arrangement, not the coordinates.
export function layoutFrom({ rects, mode = 'row', gap = 24, padding = 0, columns = 0, align = 'center', rtl = true, distribute = false }) {
  return {
    mode, gap: num(gap), padding: num(padding), columns: num(columns), align, rtl,
    distribute: !!distribute,
    ids: readingOrder(rects, { rtl }).map((r) => r.id),
    sizes: readingOrder(rects, { rtl }).map((r) => ({ id: r.id, w: num(r.w), h: num(r.h) }))
  };
}

// Replay a stored layout against a new artboard size: positions move, item sizes stay.
export function reflow(layout, { width, height }) {
  if (!layout || !Array.isArray(layout.sizes)) return [];
  const rects = layout.sizes.map((s) => ({ id: s.id, x: 0, y: 0, w: s.w, h: s.h }));
  return plan(rects, { ...layout, width, height, rtl: layout.rtl !== false });
}

// Does a plan stay inside the artboard? Reported to the UI so it can say so instead of silently
// pushing artwork off the canvas.
export function overflow(planned, { width, height }) {
  let right = 0;
  let bottom = 0;
  for (const r of planned) {
    right = Math.max(right, num(r.x) + num(r.w));
    bottom = Math.max(bottom, num(r.y) + num(r.h));
  }
  return { overX: Math.max(0, right - num(width)), overY: Math.max(0, bottom - num(height)) };
}
