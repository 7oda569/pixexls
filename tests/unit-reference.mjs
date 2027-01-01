// The reference picture's measurements, checked against pictures whose answers are known because they
// were drawn: a white square on black in a known corner, a bright top edge, a warm grey, a soft gradient.
// If these pass, a real photo's numbers mean something; if they fail, the panel is guessing.
import { measureImage, dominantColours, subjectPlacement, lightDirection, estimateKelvin, luminanceStats } from '../js/engines/reference-measure.js';
import { buildImagePrompt } from '../js/engines/prompt-builder.js';

let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

// A canvas the size we say, painted by a function of x and y.
const draw = (w, h, fn) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [r, g, b, a = 255] = fn(x, y, w, h);
      const i = (y * w + x) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
    }
  }
  return { data, width: w, height: h };
};

// 1 · a white square on black, in the top-left quarter
const square = draw(200, 200, (x, y) => (x >= 20 && x < 80 && y >= 20 && y < 80 ? [255, 255, 255] : [0, 0, 0]));
const sq = subjectPlacement(square);
check('1 · مركز الموضوع في الربع الشمال غربي', sq.centreX > 20 && sq.centreX < 30 && sq.centreY > 20 && sq.centreY < 30, `x ${sq.centreX}% · y ${sq.centreY}%`);
check('2 · الهامش الشمال غربي ١٠٪ واليمين تحته واسع', Math.abs(sq.margins.left - 10) < 2 && Math.abs(sq.margins.top - 10) < 2 && sq.margins.right > 55, JSON.stringify(sq.margins));
check('3 · تغطية الموضوع ٩٪ من الصورة', Math.abs(sq.coverage - 9) < 2, `${sq.coverage}%`);

// 4 · colours: two buckets only, black dominating
const cols = dominantColours(square, 3);
check('4 · اللون الغالب أسود والتاني أبيض', cols[0].hex === '#000000' && cols[1].hex === '#FFFFFF', cols.map((c) => `${c.hex} ${c.coverage}%`).join(' · '));
check('5 · النسب مجموعها ~١٠٠٪', Math.abs(cols.reduce((s, c) => s + c.coverage, 0) - 100) < 1.5, String(cols.reduce((s, c) => s + c.coverage, 0)));

// 6 · light from above: a bright band at the top
const topLit = draw(200, 200, (x, y) => (y < 30 ? [255, 255, 255] : [40, 40, 40]));
const light = lightDirection(topLit);
check('6 · ضوء من فوق = زاوية قريبة من ٠°', light.angle <= 20 || light.angle >= 340, `${light.angle}°`);

// 7 · light from the right
const rightLit = draw(200, 200, (x) => (x > 170 ? [255, 255, 255] : [40, 40, 40]));
const rl = lightDirection(rightLit);
check('7 · ضوء من اليمين = زاوية قريبة من ٩٠°', rl.angle > 60 && rl.angle < 120, `${rl.angle}°`);

// 8 · a hard edge reads hard, a long gradient reads soft
const hardEdge = draw(200, 200, (x) => (x < 100 ? [10, 10, 10] : [240, 240, 240]));
const softGrad = draw(200, 200, (x) => { const v = Math.round((x / 199) * 245 + 5); return [v, v, v]; });
check('8 · الحافة الحادة بتتقري حادة', lightDirection(hardEdge).soft === false, String(lightDirection(hardEdge).edgeRatio));
check('9 · التدرّج بيعتبر ناعم', lightDirection(softGrad).soft === true, String(lightDirection(softGrad).edgeRatio));

// 10 · a warm picture estimates a low Kelvin, a cool one a high Kelvin
const warm = draw(64, 64, () => [240, 170, 120]);
const cool = draw(64, 64, () => [120, 170, 240]);
check('10 · الدافي أقل من ٥٦٠٠ والبارد أعلى', estimateKelvin(warm).kelvin < 5600 && estimateKelvin(cool).kelvin > 5600, `${estimateKelvin(warm).kelvin}K / ${estimateKelvin(cool).kelvin}K`);
check('11 · والكلفن موسوم تقدير', estimateKelvin(warm).estimate === true);

// 12 · contrast in stops: black against white is about 8
const bw = draw(64, 64, (x) => (x < 32 ? [0, 0, 0] : [255, 255, 255]));
check('12 · التباين بين أسود وأبيض ~٨ stops', Math.abs(luminanceStats(bw).stdDev - 127) < 3 && measureImage(bw).stats.stops >= 7, `${measureImage(bw).stats.stops} stops · sd ${Math.round(luminanceStats(bw).stdDev)}`);

// 13 · the whole measurement reaches the prompt, marked as measured
const m = measureImage(square);
check('13 · القياسات كلها موسومة «مقاس»', Object.values(m.measured).every((v) => v.from === 'measured'), Object.keys(m.measured).join(', '));
const built = buildImagePrompt({ idea: 'a poster of a white square', presetId: 'vector-poster', aspect: '1:1', provider: 'worker-flux', measured: m.measured });
check('14 · القيم المقاسة بقت جوه البرومبت', /#000000|#FFFFFF/.test(built.prompt) && built.measures['lighting.kelvin'].from === 'measured', built.prompt.slice(0, 90));
check('15 · والقيمة المقاسة غلبت القاعدة', built.measures['subject.scale'].from === 'measured' && built.measures['subject.scale'].value === Math.round(m.place.coverage), `${built.measures['subject.scale'].value}%`);

// 16 · a transparent picture does not invent numbers
const empty = draw(32, 32, () => [0, 0, 0, 0]);
const em = measureImage(empty);
check('16 · صورة فاضية مش بتخترع أرقام', em.stats.mean === 0 && em.place.centreX === 50, JSON.stringify(em.stats));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
