// Unit checks for the exact pixel morphology behind selection grow/shrink. No browser: pure masks.
// The invariant for an outward offset of a simple polygon is Steiner's formula,
//   area(offset) = area + perimeter * d + π * d²,
// which the old vertex-bisector method breaks at every reflex (concave) corner.
import { morphMask, traceContours, distanceTo } from '../js/engines/selection-morph.js';

const results = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const W = 200, H = 200;
const make = () => new Uint8Array(W * H);
const fillRect = (m, x, y, w, h) => { for (let j = y; j < y + h; j += 1) for (let i = x; i < x + w; i += 1) m[j * W + i] = 1; };
const area = (m) => m.reduce((s, v) => s + v, 0);
const near = (got, want, tol) => Math.abs(got - want) <= want * tol;

// --- square 40×40 grown by 8 ---
const sq = make(); fillRect(sq, 80, 80, 40, 40);
const grew = morphMask(sq, W, H, 8);
const wantGrow = 40 * 40 + 4 * 40 * 8 + Math.PI * 64;
check('مربع ٤٠×٤٠ + ٨px = صيغة شتاينر (A + P·d + πd²)', near(area(grew), wantGrow, 0.02),
  `${area(grew)} مقابل ${Math.round(wantGrow)}`);

// --- the same square shrunk by 8 ---
const shrunk = morphMask(sq, W, H, -8);
check('مربع ٤٠×٤٠ − ٨px = ٢٤×٢٤', near(area(shrunk), 24 * 24, 0.03), `${area(shrunk)} مقابل 576`);

// --- concave L: 40×40 minus a 20×20 corner (area 1200, perimeter 160) ---
const L = make(); fillRect(L, 80, 80, 40, 20); fillRect(L, 80, 100, 20, 20);
const areaL = area(L);
check('مساحة الحرف L المحسوبة صح', areaL === 1200, String(areaL));
const grewL = morphMask(L, W, H, 6);
const wantL = 1200 + 160 * 6 + Math.PI * 36;
check('L مقعّر + ٦px = صيغة شتاينر (ده اللي الطريقة القديمة كانت بتكسره)', near(area(grewL), wantL, 0.03),
  `${area(grewL)} مقابل ${Math.round(wantL)}`);

// A reflex corner must not eat area: the offset L has to contain every point within 6px of it.
const distL = distanceTo(L, W, H, 1);
let outside = 0;
for (let i = 0; i < W * H; i += 1) if (distL[i] <= 6 && grewL[i] !== 1) outside += 1;
check('كل بكسل جوه ٦px من الشكل موجود في الناتج', outside === 0, `${outside} بكسل ناقص`);

// --- contours: a rectangle comes back as one loop of 4 points ---
const loops = traceContours(sq, W, H);
check('حدود المربع = لوب واحد', loops.length === 1, `${loops.length} لوب`);
check('والتقاطعات المضلّعة اتشالت (٤ نقاط مش ٤٠٠)', loops[0]?.length === 4, `${loops[0]?.length} نقطة`);

// --- a ring keeps its hole as a second loop ---
const ring = make(); fillRect(ring, 60, 60, 80, 80);
for (let j = 80; j < 120; j += 1) for (let i = 80; i < 120; i += 1) ring[j * W + i] = 0;
const ringLoops = traceContours(ring, W, H);
check('الحلقة بترجع لوبين (الحد الخارجي + الخرم)', ringLoops.length === 2, `${ringLoops.length} لوب`);

// --- shrinking a shape thinner than 2d empties it instead of inverting it ---
const thin = make(); fillRect(thin, 90, 90, 20, 6);
const gone = morphMask(thin, W, H, -5);
check('شكل أرفع من ٢×d بيختفي بدل ما بيتقلب', area(gone) === 0, `${area(gone)} بكسل`);

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
