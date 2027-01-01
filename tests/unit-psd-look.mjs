// The look comparison, on fingerprints built by hand: the maths has to pass a real match, fail a moved
// pixel, and refuse a comparison it cannot make. No canvas here — lookFingerprint is exercised in the
// browser test; this file owns the arithmetic and the stop threshold.
import { compareLooks, describeLook, LOOK_STOP } from '../js/engines/psd-look.js';

let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const fp = (pixels, w = 8, h = 8) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    const p = pixels[i] || [0, 0, 0];
    data[i * 4] = p[0]; data[i * 4 + 1] = p[1]; data[i * 4 + 2] = p[2]; data[i * 4 + 3] = 255;
  }
  return { ok: true, w, h, data, blank: false };
};
const solid = (v, w = 8, h = 8) => fp(new Array(w * h).fill([v, v, v]), w, h);

const same = compareLooks(solid(120), solid(120));
check('1 · صورتين زي بعض: صفر فرق', same.ok && same.meanDiff === 0 && same.changedPct === 0 && same.pass === true, `mean ${same.meanDiff} · ${same.changedPct}%`);

const oneLevel = solid(120);
const shifted = new Uint8ClampedArray(oneLevel.data);
for (let i = 0; i < shifted.length; i += 4) { shifted[i] = 120.4; }
const near = compareLooks(oneLevel, { ...oneLevel, data: shifted });
check('2 · فرق أقل من نص مستوى بيدخل جوّه الحد', near.pass === true, `mean ${near.meanDiff}`);

// One pixel of 64 changed by 200 levels = 1.56% of the picture: over the tenth-of-a-percent bar.
const dot = solid(120);
const dotted = new Uint8ClampedArray(dot.data);
dotted[0] = 255; dotted[1] = 255; dotted[2] = 255;
const dotCmp = compareLooks(dot, { ...dot, data: dotted });
check('3 · بكسل واحد اتغيّر كتير بيرجع «فوق الحد»', dotCmp.pass === false, `mean ${dotCmp.meanDiff} · ${dotCmp.changedPct}% · worst ${dotCmp.worst}`);

// A real move: half the picture darkened — the cleanup must never do this.
const half = solid(120);
const halfDark = new Uint8ClampedArray(half.data);
for (let i = 0; i < 32 * 4; i += 4) { halfDark[i] = 20; halfDark[i + 1] = 20; halfDark[i + 2] = 20; }
const halfCmp = compareLooks(half, { ...half, data: halfDark });
check('4 · نص الصورة اتغيّر: مرفوض بأرقام واضحة', halfCmp.pass === false && halfCmp.changedPct === 50, `${halfCmp.changedPct}% · mean ${halfCmp.meanDiff}`);

check('5 · مقاسين مختلفين: مفيش مقارنة', compareLooks(solid(120, 8, 8), solid(120, 9, 8)).ok === false);
check('6 · صورة ناقصة: مفيش مقارنة', compareLooks(null, solid(120)).ok === false);

const sentence = describeLook(halfCmp, 'ar');
check('7 · الجملة فيها الرقمين بالكلام', /50%/.test(sentence) && /٢٥٥|255/.test(sentence), sentence);
check('8 · الحد مكتوب في الكود بالطرفين', LOOK_STOP.meanDiff === 0.5 && LOOK_STOP.changedPct === 0.1, JSON.stringify({ meanDiff: LOOK_STOP.meanDiff, changedPct: LOOK_STOP.changedPct }));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
