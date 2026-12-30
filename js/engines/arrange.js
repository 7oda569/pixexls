// Align and distribute — the classic arrangement commands, as pure geometry. No DOM, no store:
// every function takes rects in, returns new rects out, so the same numbers can be tested directly.
//
// Alignment works against the selection's own bounding box (that is what a user expects when they
// select three things and press "align left"), with an option to align against the artboard instead.

export const ALIGN_MODES = ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'];

const r = (n) => Math.round(n);
const span = (rects) => {
  const xs = rects.map((x) => x.x), xe = rects.map((x) => x.x + x.w);
  const ys = rects.map((y) => y.y), ye = rects.map((y) => y.y + y.h);
  return { left: Math.min(...xs), right: Math.max(...xe), top: Math.min(...ys), bottom: Math.max(...ye) };
};

export function alignRects(rects, mode, { bounds = null } = {}) {
  if (!Array.isArray(rects) || rects.length < 1) return [];
  if (!ALIGN_MODES.includes(mode)) return rects.map((x) => ({ id: x.id, x: x.x, y: x.y }));
  const b = bounds || span(rects);
  return rects.map((x) => {
    let { x: nx, y: ny } = x;
    if (mode === 'left') nx = b.left;
    else if (mode === 'right') nx = b.right - x.w;
    else if (mode === 'hcenter') nx = (b.left + b.right) / 2 - x.w / 2;
    else if (mode === 'top') ny = b.top;
    else if (mode === 'bottom') ny = b.bottom - x.h;
    else if (mode === 'vcenter') ny = (b.top + b.bottom) / 2 - x.h / 2;
    return { id: x.id, x: r(nx), y: r(ny) };
  });
}

// Equal gaps, not equal centres: the space between neighbours comes out identical, which is what
// reads as "distributed" to the eye when the items have different sizes. The first and last items
// stay where they are.
export function distributeRects(rects, axis = 'x') {
  if (!Array.isArray(rects) || rects.length < 3) return (rects || []).map((x) => ({ id: x.id, x: x.x, y: x.y }));
  const key = axis === 'y' ? 'y' : 'x';
  const size = key === 'x' ? 'w' : 'h';
  const sorted = [...rects].sort((a, b) => (a[key] + a[size] / 2) - (b[key] + b[size] / 2));
  const first = sorted[0], last = sorted[sorted.length - 1];
  const start = first[key];
  const end = last[key] + last[size];
  const totalSize = sorted.reduce((s, it) => s + it[size], 0);
  const gap = (end - start - totalSize) / (sorted.length - 1);
  const out = [];
  let cursor = start;
  for (const item of sorted) {
    out.push({ id: item.id, x: key === 'x' ? r(cursor) : item.x, y: key === 'y' ? r(cursor) : item.y, gap: Math.round(gap * 100) / 100 });
    cursor += item[size] + gap;
  }
  return out;
}

// The measured gaps between neighbours, so a test (and the panel) can prove the spacing is equal
// instead of trusting that a button did something.
export function gapsBetween(rects, axis = 'x') {
  if (!Array.isArray(rects) || rects.length < 2) return [];
  const key = axis === 'y' ? 'y' : 'x';
  const size = key === 'x' ? 'w' : 'h';
  const sorted = [...rects].sort((a, b) => a[key] - b[key]);
  const gaps = [];
  for (let i = 1; i < sorted.length; i++) gaps.push(r(sorted[i][key] - (sorted[i - 1][key] + sorted[i - 1][size])));
  return gaps;
}
