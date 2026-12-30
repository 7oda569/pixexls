// Dimensions in Arabic text. "800×600" written straight into an RTL paragraph comes out on screen as
// "600×800": the two number runs are LTR, but the × between them is a neutral that resolves to the
// paragraph direction, so the runs get re-ordered. Wrapping the pair in a left-to-right isolate makes
// it read the way it was measured. Invisible characters, so callers keep writing `${dims(w, h)}`.
const LRI = '\u2066'; // left-to-right isolate
const PDI = '\u2069'; // pop directional isolate

export function dims(w, h) {
  return `${LRI}${w}×${h}${PDI}`;
}

// A point or a coordinate pair has the same problem for the same reason.
export function pair(x, y) {
  return `${LRI}(${x}, ${y})${PDI}`;
}
