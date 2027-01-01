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

// A local edit runs the same colour maths as the adjustments panel, on a masked region, and the same
// filter maths for its blur — so it reuses those units and adds the two the region itself owns.
export const LOCAL_UNITS = {
  'le-brightness': ADJUST_UNITS['adj-brightness'],
  'le-contrast': ADJUST_UNITS['adj-contrast'],
  'le-saturation': ADJUST_UNITS['adj-saturation'],
  'le-hue': ADJUST_UNITS['adj-hue'],
  'le-blur': (v) => ({ text: `${px(v / 2)} blur inside the region`, formula: 'gaussian blur, radius = value ÷ 2, masked to the region' }),
  'le-feather': (v) => ({ text: `${px(v)} mask feather`, formula: 'the region mask itself is blurred by value px (0–200)' })
};

// The background wand selects pixels whose distance from the seed colour is within the tolerance:
// sqrt(dr² + dg² + db²) ≤ tolerance × √3, so 0–120 on the slider is 0–208 of the 441 possible.
export const MASK_UNITS = {
  'bg-tol': (v) => ({ text: `colour distance ≤ ${Math.round(v * Math.sqrt(3))} of 441`, formula: 'sqrt(Δr² + Δg² + Δb²) ≤ tolerance × √3' }),
  'bg-feather': (v) => ({ text: `${px(v)} edge feather`, formula: 'the removal mask is blurred by value px' })
};

// The layer effects were already in pixels and percentages; these labels make that explicit instead of
// leaving a bare number beside a word.
export const LAYER_UNITS = {
  'layer-opacity': (v) => ({ text: `${pct(v)} opacity`, formula: 'alpha = value ÷ 100' }),
  'fx-shadow-blur': (v) => ({ text: `${px(v)} shadow blur`, formula: 'gaussian blur on the shadow silhouette' }),
  'fx-shadow-dy': (v) => ({ text: `${v > 0 ? '+' : ''}${Math.round(v)}px vertical offset`, formula: 'shadow is drawn value px below the layer' }),
  'fx-shadow-opacity': (v) => ({ text: `${pct(v)} shadow opacity`, formula: 'shadow alpha = value ÷ 100' }),
  'fx-stroke-width': (v) => ({ text: `${px(v)} stroke width`, formula: 'outline drawn value px outside the silhouette' }),
  'fx-glow-blur': (v) => ({ text: `${px(v)} glow blur`, formula: 'gaussian blur on the glow silhouette' }),
  'fx-glow-opacity': (v) => ({ text: `${pct(v)} glow opacity`, formula: 'glow alpha = value ÷ 100' }),
  'fx-inner-blur': (v) => ({ text: `${px(v)} inner shadow blur`, formula: 'gaussian blur on the inner shadow' }),
  'fx-inner-opacity': (v) => ({ text: `${pct(v)} inner shadow opacity`, formula: 'inner shadow alpha = value ÷ 100' }),
  'fx-bevel-depth': (v) => ({ text: `${px(v)} bevel depth`, formula: 'highlight and shade bands are value px wide' }),
  'fx-bevel-strength': (v) => ({ text: `${pct(v)} bevel strength`, formula: 'bevel alpha = value ÷ 100' }),
  'fx-pattern-scale': (v) => ({ text: `${px(v)} pattern tile`, formula: 'the pattern is repeated every value px' }),
  'fx-pattern-opacity': (v) => ({ text: `${pct(v)} pattern opacity`, formula: 'pattern alpha = value ÷ 100' }),
  'fx-satin-distance': (v) => ({ text: `${px(v)} satin distance`, formula: 'the satin band is offset by value px' }),
  'fx-satin-opacity': (v) => ({ text: `${pct(v)} satin opacity`, formula: 'satin alpha = value ÷ 100' })
};

export const UNIT_MAP = { ...FILTER_UNITS, ...ADJUST_UNITS, ...LOCAL_UNITS, ...MASK_UNITS, ...LAYER_UNITS };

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
