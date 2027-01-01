// The sensor: what the prompt asked for, what the picture actually came back with, and the gap between
// them. The measuring functions are the ones already used for reference pictures (reference-measure.js),
// so the numbers on both sides come from the same instruments.
//
// The provider is not deterministic: the same prompt twice gave 79% different pixels. So this compares
// closeness, not equality, and it never edits the prompt — it shows the gap and suggests a sentence.
import { measureImage } from './reference-measure.js';

// One rule per value: how the gap is counted, and what still counts as close. Each number is written
// with the reason it was picked, so a reading can be argued with instead of trusted blindly.
export const SENSOR_RULES = {
  'lighting.kelvin': { label: 'حرارة اللون', unit: 'K', kind: 'ratio', tolerance: 0.2, why: 'المزوّد بيقدّر الحرارة تقدير تقريبي — ٢٠٪ فرق مقبول' },
  'lighting.angle': { label: 'اتجاه الإضاءة', unit: '°', kind: 'angle', tolerance: 30, why: 'اتجاه الضوء بيتقاس من مركز اللامع — ٣٠° سماحية' },
  'lighting.quality': { label: 'نعومة الإضاءة', unit: '°', kind: 'class', tolerance: 0, why: 'ناعم أو حاد — مقارنة نوع مش رقم' },
  'lighting.contrast': { label: 'التباين', unit: 'stops', kind: 'abs', tolerance: 0.7, why: 'من p5 لـp95 — أقل من ٠٫٧ stop فرق مش باين' },
  'background.luminance': { label: 'سطوع الخلفية', unit: '%', kind: 'abs', tolerance: 15, why: '١٥ نقطة من ١٠٠ قبل ما العين تلاحظ' },
  'subject.scale': { label: 'حجم الموضوع', unit: '%', kind: 'abs', tolerance: 15, why: 'نسبة البكسلات اللي الموضوع واخدها من الكادر' },
  'colors.hex': { label: 'اللون السائد', unit: 'hex', kind: 'colour', tolerance: 70, why: 'مسافة في RGB — ٧٠ أقل من تغيير لون واضح' },
  'composition.headline': { label: 'شريط العنوان', unit: '%', kind: 'abs', tolerance: 15, why: 'نسبة التلت العلوي الساكن — ١٥ نقطة قبل ما يبان فرق' },
  'composition.margin': { label: 'الهامش', unit: '%', kind: 'abs', tolerance: 6, why: 'أضيق مسافة بين الهدف والحد — ٦ نقطة من العرض' },
  'composition.negative': { label: 'المساحة السلبية', unit: '%', kind: 'abs', tolerance: 15, why: 'نسبة البلوكات الساكنة في الكادر — ١٥ نقطة' }
};

const rgb = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

const colourDistance = (a, b) => {
  const x = rgb(a); const y = rgb(b);
  if (!x || !y) return null;
  return Math.round(Math.sqrt((x.r - y.r) ** 2 + (x.g - y.g) ** 2 + (x.b - y.b) ** 2));
};

const angleGap = (a, b) => {
  const d = Math.abs((Number(a) - Number(b) + 540) % 360 - 180);
  return Math.round(d);
};

// Which of the two colours in a measured palette is nearest to the one the prompt asked for.
const nearest = (wanted, list) => {
  const wantedHex = String(wanted || '').split(/\s+/).filter(Boolean);
  if (!wantedHex.length) return { hex: '', gap: null };
  let best = { hex: '', gap: Infinity };
  for (const w of wantedHex) {
    for (const got of list) {
      const d = colourDistance(w, got);
      if (d !== null && d < best.gap) best = { hex: got, gap: d };
    }
  }
  return Number.isFinite(best.gap) ? best : { hex: '', gap: null };
};

// The comparison itself. `requested` and `measured` are both maps of key → { value, unit }.
export function compareToPrompt(requested, measured) {
  const rows = [];
  for (const key of Object.keys(SENSOR_RULES)) {
    const rule = SENSOR_RULES[key];
    const want = requested && requested[key];
    const got = measured && measured[key];
    if (!want || want.value === null || want.value === undefined) continue;
    if (!got || got.value === null || got.value === undefined) {
      rows.push({ key, label: rule.label, required: String(want.value), actual: '—', delta: null, unit: rule.unit, close: false, note: 'مفيش قياس للقيمة دي في الصورة' });
      continue;
    }
    let delta = null; let close = false; let actual = got.value;
    if (rule.kind === 'ratio') {
      const a = Number(want.value); const b = Number(got.value);
      delta = a ? Math.round(((b - a) / a) * 1000) / 10 : null;
      close = delta !== null && Math.abs(delta) <= rule.tolerance * 100;
      actual = `${b}${rule.unit}`;
    } else if (rule.kind === 'angle') {
      delta = angleGap(want.value, got.value);
      close = delta <= rule.tolerance;
      actual = `${got.value}${rule.unit}`;
    } else if (rule.kind === 'class') {
      // Both sides may name the class, or only carry its number (8° hard, 60° soft). Either way the
      // comparison is class to class — never a number against the word «soft», which is how this used
      // to come back undefined.
      const klass = (v) => (v && v.id ? String(v.id) : Number(v && v.value) >= 40 ? 'soft' : 'hard');
      close = klass(want) === klass(got);
      delta = close ? 0 : 1;
      actual = klass(got) === 'soft' ? 'ناعمة' : 'حادة';
    } else if (rule.kind === 'colour') {
      const near = nearest(want.value, String(got.value).split(/\s+/).filter(Boolean));
      delta = near.gap;
      close = delta !== null && delta <= rule.tolerance;
      actual = near.hex || String(got.value);
    } else {
      delta = Math.round((Number(got.value) - Number(want.value)) * 10) / 10;
      close = Math.abs(delta) <= rule.tolerance;
      actual = `${got.value}${rule.unit}`;
    }
    rows.push({
      key,
      label: rule.label,
      required: String(want.value) + (rule.kind === 'colour' || rule.kind === 'class' ? '' : rule.unit),
      actual,
      delta,
      unit: rule.kind === 'ratio' ? '%' : rule.unit,
      close,
      why: rule.why
    });
  }
  const far = rows.filter((r) => !r.close);
  return {
    ok: true,
    rows,
    total: rows.length,
    closeCount: rows.length - far.length,
    farCount: far.length,
    verdict: rows.length && far.length === 0 ? 'close' : 'far',
    // Said out loud, because a person reading «قريب» needs to know what it does and does not mean.
    caveat: 'المزوّد مش ثابت: نفس البرومبت مرتين بيطلع صورتين مختلفتين (٧٩٪ من البكسلات). الرقم ده بيقيس قرب من اللي طلبته، مش تطابق.'
  };
}

// One sentence for the panel, with the counts inside it.
export function describeSensor(result, lang = 'ar') {
  const ar = lang === 'ar';
  if (!result || !result.ok) return ar ? 'مفيش قياس.' : 'Nothing measured.';
  if (!result.total) return ar ? 'البرومبت مطلبش قيم قابلة للقياس.' : 'The prompt asked for no measurable values.';
  const head = result.verdict === 'close'
    ? (ar ? `قريب: ${result.closeCount} من ${result.total} قيمة في السماحية.` : `Close: ${result.closeCount} of ${result.total} within tolerance.`)
    : (ar ? `بعيد: ${result.farCount} من ${result.total} قيمة برّا السماحية.` : `Far: ${result.farCount} of ${result.total} outside tolerance.`);
  return head;
}

// A suggestion, never an edit: the sentence a person could paste to close the widest gap.
export function suggestFix(result, lang = 'ar') {
  const ar = lang === 'ar';
  if (!result || !result.ok) return '';
  const far = result.rows.filter((r) => !r.close);
  if (!far.length) return '';
  const worst = far.slice().sort((a, b) => Math.abs(b.delta || 0) - Math.abs(a.delta || 0))[0];
  const want = worst.required;
  const map = {
    'lighting.kelvin': ar ? `حدّد حرارة اللون عند ${want} بوضوح، ومن غير أي إضاءة مختلطة` : `Set the colour temperature at ${want} and avoid mixed lighting`,
    'lighting.angle': ar ? `حدّد اتجاه الضوء ${want} من الكادر` : `Put the light at ${want} from the frame`,
    'lighting.quality': ar ? `خلّي الإضاءة ${want === '60°' ? 'ناعمة' : 'حادة'} زي ما الطلب` : `Make the light match the requested softness`,
    'lighting.contrast': ar ? `اضبط التباين على ${want} من غير ما تسدّ الظلال` : `Hold the contrast at ${want}`,
    'background.luminance': ar ? `خلّي سطوع الخلفية ${want} عشان العنوان يفضل مقروء` : `Keep the background at ${want} luminance`,
    'subject.scale': ar ? `خلّي الموضوع واخد ${want} من الكادر` : `Let the subject take ${want} of the frame`,
    'colors.hex': ar ? `استخدم اللون ${want} كلون سائد فعلي` : `Use ${want} as the actual dominant colour`
  };
  return map[worst.key] || '';
}

// The whole reading for one picture: measure it, compare it, and hand back the rows.
export function readPicture(img, requested, lang = 'ar') {
  const measured = measureImage(img);
  const result = compareToPrompt(requested, measured.measured);
  return { ...result, measured, sentence: describeSensor(result, lang), suggestion: suggestFix(result, lang) };
}

// A picture that arrives as a data URL (what the generator hands back) measured the same way as a file.
// One path for both, so the panel cannot end up measuring one thing and showing another.
export function readDataUrl(dataUrl, requested, lang = 'ar') {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      try { resolve(readPicture(ctx.getImageData(0, 0, canvas.width, canvas.height), requested, lang)); }
      catch (err) { resolve({ ok: false, reason: String((err && err.message) || err) }); }
    };
    img.onerror = () => resolve({ ok: false, reason: 'unreadable' });
    img.src = dataUrl;
  });
}
