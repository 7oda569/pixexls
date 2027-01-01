// The three composition numbers a prompt asks for and nobody was reading off the picture:
//   headline band  how much of the top third is quiet enough to carry a headline
//   tight margin   the narrowest gap between the subject and the frame edge
//   negative space how much of the whole frame is quiet
//
// Everything is counted in 8×8 blocks. A block is the smallest area where "flat" means something:
// a single pixel is noise, a whole image is an average that hides both. Quiet = the luminance inside
// the block barely moves (standard deviation under QUIET). These are measurements, not estimates, and
// the reasons come back with the numbers so a person can argue with them.
const QUIET = 8;      // luminance std-dev inside a block, out of 255
const SUBJECT = 60;   // RGB distance from the dominant colour before a pixel counts as the subject
const BLOCK = 8;
const STEP = 2;       // sample every other pixel: a block is 4×4 samples, enough for a std-dev

const LUM = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function blocks(img) {
  const { data, width, height } = img;
  const out = [];
  for (let by = 0; by + BLOCK <= height; by += BLOCK) {
    for (let bx = 0; bx + BLOCK <= width; bx += BLOCK) {
      const values = [];
      for (let y = by; y < by + BLOCK; y += STEP) {
        for (let x = bx; x < bx + BLOCK; x += STEP) {
          const i = (y * width + x) * 4;
          if (data[i + 3] === 0) continue;
          values.push(LUM(data[i], data[i + 1], data[i + 2]));
        }
      }
      if (!values.length) continue;
      const mean = values.reduce((s, v) => s + v, 0) / values.length;
      const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
      out.push({ x: bx, y: by, stdDev: Math.sqrt(variance) });
    }
  }
  return out;
}

// How much of the top third is quiet, as a percentage of that third.
export function headlineBand(img) {
  const list = blocks(img);
  const third = Math.round((img.height * 1) / 3);
  const top = list.filter((b) => b.y < third);
  if (!top.length) return { value: 0, why: 'مفيش بلوكات كفاية فوق' };
  const quiet = top.filter((b) => b.stdDev < QUIET).length;
  const value = Math.round((quiet / top.length) * 100);
  return { value, why: `${quiet} من ${top.length} بلوك في التلت العلوي ساكن (انحراف أقل من ${QUIET})` };
}

// The share of the whole frame that is quiet enough to read as negative space.
export function negativeShare(img) {
  const list = blocks(img);
  if (!list.length) return { value: 0, why: 'مفيش بلوكات كفاية' };
  const quiet = list.filter((b) => b.stdDev < QUIET).length;
  const value = Math.round((quiet / list.length) * 100);
  return { value, why: `${quiet} من ${list.length} بلوك ساكن في الكادر كله` };
}

// The narrowest of the four gaps between the subject and the frame edge, as a percentage of the side
// it sits on. The subject is whatever differs from the picture's dominant colour by more than SUBJECT.
export function tightMargin(img) {
  const { data, width, height } = img;
  const counts = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const b = counts.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    b.n += 1; b.r += data[i]; b.g += data[i + 1]; b.b += data[i + 2];
    counts.set(key, b);
  }
  let best = null;
  for (const b of counts.values()) if (!best || b.n > best.n) best = b;
  if (!best) return { value: 0, why: 'الصورة فاضية' };
  const bg = [best.r / best.n, best.g / best.n, best.b / best.n];
  let minX = width; let maxX = -1; let minY = height; let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      const d = Math.sqrt((data[i] - bg[0]) ** 2 + (data[i + 1] - bg[1]) ** 2 + (data[i + 2] - bg[2]) ** 2);
      if (d <= SUBJECT) continue;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return { value: 0, why: 'مفيش حاجة مختلفة عن لون الخلفية' };
  const gaps = {
    top: (minY / height) * 100,
    bottom: ((height - 1 - maxY) / height) * 100,
    left: (minX / width) * 100,
    right: ((width - 1 - maxX) / width) * 100
  };
  const side = Object.keys(gaps).sort((a, b) => gaps[a] - gaps[b])[0];
  const value = Math.round(gaps[side] * 10) / 10;
  return { value, why: `أضيق مسافة من الهدف للحد: ${side} ${value}%` };
}

// All three in one call, shaped like the other measured values.
export function frameMeasures(img) {
  const head = headlineBand(img);
  const neg = negativeShare(img);
  const marg = tightMargin(img);
  return {
    'composition.headline': { value: head.value, unit: '%', from: 'measured', why: head.why },
    'composition.negative': { value: neg.value, unit: '%', from: 'measured', why: neg.why },
    'composition.margin': { value: marg.value, unit: '%', from: 'measured', why: marg.why }
  };
}
