// Unit checks for the Smart Layout engine (req. 49). Geometry only, no browser.
import { plan, reflow, layoutFrom, overflow, readingOrder, columnsThatFit } from '../js/engines/smart-layout.js';
let pass = 0; let fail = 0;
const check = (name, ok, detail = '') => { if (ok) { pass += 1; console.log(`PASS  ${name}`); } else { fail += 1; console.log(`FAIL  ${name} — ${detail}`); } };
const overlaps = (rs) => rs.some((a, i) => rs.some((b, j) => i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));

const three = [
  { id: 'a', x: 400, y: 10, w: 200, h: 100 },
  { id: 'b', x: 100, y: 20, w: 300, h: 120 },
  { id: 'c', x: 700, y: 400, w: 150, h: 150 }
];

const row = plan(three, { mode: 'row', gap: 20, padding: 30, width: 1080 });
check('صف: مفيش تراكب', !overlaps(row));
// a sits at x=400, b at x=100 on the same visual row: right-to-left reading puts a first.
check('صف: الترتيب من اليمين لليسار', row.map((r) => r.id).join('') === 'abc', JSON.stringify(row.map((r) => r.id)));
const ltr = plan(three, { mode: 'row', gap: 20, padding: 30, width: 1080, rtl: false });
check('صف: الترتيب من الشمال لليمين', ltr.map((r) => r.id).join('') === 'bac', JSON.stringify(ltr.map((r) => r.id)));
check('صف: بيبدأ من الهامش', row[0].x === 30);
check('صف: المسافة بين العناصر ٢٠', row[1].x === row[0].x + row[0].w + 20, `${row[1].x} vs ${row[0].x + row[0].w + 20}`);

const col = plan(three, { mode: 'column', gap: 12, padding: 10, width: 1080 });
check('عمودي: مفيش تراكب', !overlaps(col));
check('عمودي: المسافة ١٢', col[1].y === col[0].y + col[0].h + 12);

const grid = plan(three, { mode: 'grid', gap: 16, padding: 24, width: 1080, height: 1920 });
check('شبكة: مفيش تراكب', !overlaps(grid));
check('شبكة: جوه اللوحة', overflow(grid, { width: 1080, height: 1920 }).overX === 0);

const narrow = plan(three, { mode: 'grid', gap: 16, padding: 24, width: 500, height: 800 });
check('شبكة ضيقة: مفيش تراكب', !overlaps(narrow), JSON.stringify(narrow));
check('شبكة ضيقة: أعمدة أقل', columnsThatFit(three, { width: 500, gap: 16, padding: 24 }) < columnsThatFit(three, { width: 1080, gap: 16, padding: 24 }));

const layout = layoutFrom({ rects: three, mode: 'grid', gap: 16, padding: 24, width: 1080 });
const big = reflow(layout, { width: 1600, height: 900 });
const small = reflow(layout, { width: 600, height: 900 });
check('إعادة التوزيع بعد التكبير: مفيش تراكب', !overlaps(big));
check('إعادة التوزيع بعد التصغير: مفيش تراكب', !overlaps(small));
check('الأحجام بتفضل زي ما هي', big.every((r) => layout.sizes.find((s) => s.id === r.id).w === r.w));

const dist = plan(three, { mode: 'row', gap: 4, padding: 0, width: 1080, distribute: true });
const gaps = [dist[1].x - (dist[0].x + dist[0].w), dist[2].x - (dist[1].x + dist[1].w)];
check('توزيع متساوي: المسافات متساوية', Math.abs(gaps[0] - gaps[1]) <= 1, JSON.stringify(gaps));
check('قراءة: الأعلى الأول', readingOrder(three)[0].id === 'a', JSON.stringify(readingOrder(three).map((r) => r.id)));

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
