// Animated film grain. Static grain belongs to a layer's filters; grain that changes every frame is
// a timeline property, so it is stored on the document and painted once per output frame with the
// frame's own seed. Deterministic: the same seed always paints the same grain, so a preview and an
// export of the same frame match.
import { makeCanvas } from './canvas-factory.js';

export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// amount 0-100 -> how far each pixel may move, in levels (0-127)
export function grainAmplitude(amount) {
  const a = Math.max(0, Math.min(100, Number(amount) || 0));
  return Math.round((a / 100) * 56);
}

// Paints grain over whatever is already on the context. Transparent pixels stay transparent: grain
// belongs to the picture, not to the empty canvas around it.
export function paintGrain(ctx, width, height, amount, seed) {
  const amp = grainAmplitude(amount);
  if (!amp || width < 1 || height < 1) return false;
  const img = ctx.getImageData(0, 0, width, height);
  const d = img.data;
  const rnd = mulberry32(seed);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const n = Math.round((rnd() * 2 - 1) * amp);
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
  return true;
}

// The seed a given frame of the timeline gets. Frame number first, then the repeat inside the
// frame, so a held frame still shimmers and two different frames never share a grain pattern.
export function grainSeed(frameIndex, repeat = 0) {
  return (Math.imul(frameIndex + 1, 73856093) ^ Math.imul(repeat + 1, 19349663)) >>> 0;
}
