// What a retouch slider actually does, in the unit of the thing it changes.
//
// The engines already had the maths; the panels were showing a bare «strength 40». This module turns each
// control into a sentence with a number and a unit, so the interface cannot say «strength» and leave the
// person guessing. Every mapping here is read off the engine code — if the engine changes, this file and
// its test change with it.

const pct = (v) => `${Math.round(v)}%`;
const px = (v) => `${Math.round(v)}px`;

export const FILTER_UNITS = {
  'fl-blur': (v) => ({ text: `${px(v / 2)} blur radius`, formula: 'gaussian blur, radius = value ÷ 2' }),
  'fl-sharpen': (v) => ({ text: `${pct(v)} unsharp amount · radius 1.6px`, formula: 'pixel + amount × (pixel − blur(pixel, 1.6px))' }),
  'fl-glow': (v) => ({ text: `${pct(v)} screen blend · halo ${px(Math.max(2, Math.round((v / 100) * 40)))}`, formula: 'screen-blended copy blurred by 2–40px (value ÷ 100 × 40)' }),
  'fl-noise': (v) => ({ text: `±${Math.round((v / 100) * 70 * 2)} levels of 255`, formula: 'deterministic grain, amplitude = value ÷ 100 × 70, applied ±2×' }),
  'fl-vignette': (v) => ({ text: `opacity ${pct((v / 100) * 95)} · 25%→72% radius`, formula: 'radial gradient from 25% to 72% of the frame, black at alpha = value ÷ 100 × 0.95' }),
  'fl-denoise': (v) => ({ text: `${v <= 33 ? 1 : v <= 66 ? 2 : 3} × 3×3 median pass${v <= 33 ? '' : 'es'}`, formula: '3×3 median per channel; 1 pass to 33, 2 to 66, 3 above' }),
  'fl-clarity': (v) => ({ text: `${pct(v)} local contrast · wide radius`, formula: 'pixel + (value ÷ 100) × (pixel − blur(pixel, max(3, long side ÷ 220)px))' }),
  'fl-motion': (v) => ({ text: `${px(v / 2)} travel`, formula: '3–24 samples drawn along a line of value ÷ 2 pixels' }),
  'fl-motion-angle': (v) => ({ text: `${Math.round(v)}° direction of travel`, formula: '0° = to the right, 90° = down, 180° = left' }),
  'fl-gradmap': (v) => ({ text: `${pct(v)} mapped to luminance ramp`, formula: 'pixel = pixel × (1 − k) + ramp(luminance) × k, k = value ÷ 100' })
};

export const ADJUST_UNITS = {
  'adj-brightness': (v) => ({ text: `${v > 0 ? '+' : ''}${Math.round(v)} of 255 levels`, formula: 'level = level + value ÷ 100 × 255' }),
  'adj-contrast': (v) => ({ text: `${v > 0 ? '+' : ''}${Math.round(v)} · factor ${((259 * ((v / 100) * 255 + 255)) / (255 * (259 - (v / 100) * 255))).toFixed(2)}×`, formula: 'factor = 259(C+255) ÷ 255(259−C), C = value ÷ 100 × 255, around mid-grey 128' }),
  'adj-saturation': (v) => ({ text: `${v > 0 ? '+' : ''}${Math.round(v)}% saturation`, formula: 'saturation matrix with s = 1 + value ÷ 100 (Rec. 709 weights 0.213/0.715/0.072)' }),
  'adj-hue': (v) => ({ text: `${Math.round(v)}° rotation`, formula: 'hue rotation matrix, the same construction as the CSS hue-rotate filter' }),
  'lv-inBlack': (v) => ({ text: `${Math.round(v)} → 0`, formula: 'input black point: levels at or below value become 0' }),
  'lv-inWhite': (v) => ({ text: `${Math.round(v)} → 255`, formula: 'input white point: levels at or above value become 255' }),
  'lv-gamma': (v) => ({ text: `γ ${Number(v).toFixed(2)}`, formula: 'midtones = ((level − in) ÷ (out − in))^(1 ÷ γ)' }),
  'lv-outBlack': (v) => ({ text: `level ${Math.round(v)} · output black`, formula: 'output black: 0 is printed as this level' }),
  'lv-outWhite': (v) => ({ text: `level ${Math.round(v)} · output white`, formula: 'output white: 255 is printed as this level' })
};

export const UNIT_MAP = { ...FILTER_UNITS, ...ADJUST_UNITS };

// The line the panel shows: the value with its unit, and the formula behind it.
export function describeControl(id, value) {
  const fn = UNIT_MAP[id];
  if (!fn) return null;
  const r = fn(Number(value));
  return { id, value: Number(value), text: r.text, formula: r.formula };
}

export function describeAll(values = {}) {
  return Object.entries(values)
    .map(([id, v]) => describeControl(id, v))
    .filter(Boolean);
}
