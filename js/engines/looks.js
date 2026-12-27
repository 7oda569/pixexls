// Looks — one-tap colour grades built only from the existing non-destructive
// adjustments and filters, so nothing here is destructive or export-only.
export const LOOKS = [
  {
    id: 'warm',
    ar: 'دافي', en: 'Warm',
    adjust: { brightness: 6, contrast: 6, saturation: 14, hue: -10 },
    filters: { vignette: 14, clarity: 10 }
  },
  {
    id: 'cool',
    ar: 'بارد', en: 'Cool',
    adjust: { brightness: 2, contrast: 8, saturation: -6, hue: 16 },
    filters: { clarity: 16, vignette: 10 }
  },
  {
    id: 'faded',
    ar: 'باهت', en: 'Faded',
    adjust: { brightness: 12, contrast: -20, saturation: -24, hue: 0 },
    filters: { noise: 10 }
  },
  {
    id: 'bw',
    ar: 'أبيض وأسود', en: 'High-contrast B&W',
    adjust: { brightness: 0, contrast: 30, saturation: -100, hue: 0 },
    filters: { clarity: 22 }
  },
  {
    id: 'vintage',
    ar: 'فينتاج', en: 'Vintage',
    adjust: { brightness: 6, contrast: -8, saturation: -28, hue: -6 },
    filters: { noise: 18, vignette: 46, gradMap: 22, gradFrom: '#3b2a1b', gradTo: '#e8d3a8' }
  },
  {
    id: 'cinematic',
    ar: 'سينمائي', en: 'Cinematic',
    adjust: { brightness: -2, contrast: 20, saturation: -12, hue: 4 },
    filters: { vignette: 32, clarity: 14, gradMap: 14, gradFrom: '#12303a', gradTo: '#e8a45c' }
  }
];

export function findLook(id) {
  return LOOKS.find((l) => l.id === id) || null;
}
