// Themes (req. 160) — the editor's own palette, not the design's. Each theme is a set of CSS
// variables, applied on the root element and remembered. Every theme is checked for contrast before
// it ships: text on panel and muted text on panel both have to clear 4.5:1, or the theme is not
// offered at all (a pretty theme you cannot read is a bug, not a style).
const KEY = 'pixexls.theme.v1';

export const THEMES = [
  {
    id: 'dark',
    ar: 'داكن (افتراضي)',
    en: 'Dark (default)',
    vars: {
      '--bg': '#100e0d', '--panel': '#191614', '--panel-2': '#221e1b', '--panel-3': '#2b2521', '--line': '#332c26',
      '--txt': '#f4efe8', '--muted': '#a89a8b', '--accent': '#e8b464', '--accent-2': '#c98a3f',
      '--stage': '#0b0a09'
    }
  },
  {
    id: 'light',
    ar: 'فاتح',
    en: 'Light',
    vars: {
      '--bg': '#f4f1ec', '--panel': '#ffffff', '--panel-2': '#f0ece5', '--panel-3': '#e4ded4', '--line': '#cfc6b8',
      '--txt': '#1d1a17', '--muted': '#5d5449', '--accent': '#8a5a12', '--accent-2': '#6d4710',
      '--stage': '#d9d3c8'
    }
  },
  {
    id: 'midnight',
    ar: 'أزرق ليلي',
    en: 'Midnight',
    vars: {
      '--bg': '#0b1020', '--panel': '#121a2e', '--panel-2': '#18233c', '--panel-3': '#1f2c49', '--line': '#2b3a5c',
      '--txt': '#eaf0ff', '--muted': '#9fb0cf', '--accent': '#7aa2ff', '--accent-2': '#4f7ae0',
      '--stage': '#070c18'
    }
  },
  {
    id: 'sepia',
    ar: 'ورقي',
    en: 'Paper',
    vars: {
      '--bg': '#efe7d7', '--panel': '#faf5e9', '--panel-2': '#f0e8d6', '--panel-3': '#e3d8c1', '--line': '#cbbda1',
      '--txt': '#2a2118', '--muted': '#6a5b46', '--accent': '#8a5a12', '--accent-2': '#6b4409',
      '--stage': '#ded3bd'
    }
  }
];

export function themeById(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function currentTheme() {
  try {
    const raw = localStorage.getItem(KEY);
    return themeById(raw || 'dark').id;
  } catch {
    return 'dark';
  }
}

// Applying is a plain variable write: no stylesheet swap, no reload, nothing to re-render.
export function applyTheme(id, { root = document.documentElement } = {}) {
  const theme = themeById(id);
  for (const [k, v] of Object.entries(theme.vars)) root.style.setProperty(k, v);
  root.dataset.theme = theme.id;
  return theme.id;
}

export function setTheme(id) {
  const clean = applyTheme(id);
  try { localStorage.setItem(KEY, clean); } catch { /* private mode */ }
  return clean;
}

// WCAG relative luminance and contrast, so "is it readable?" is a number, not an opinion.
function luminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const srgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return null;
  const light = Math.max(la, lb);
  const dark = Math.min(la, lb);
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}

// The audit the panel shows: every theme against the pairs that decide whether a screen is usable.
export function auditThemes() {
  return THEMES.map((t) => {
    const textOnPanel = contrast(t.vars['--txt'], t.vars['--panel']);
    const mutedOnPanel = contrast(t.vars['--muted'], t.vars['--panel']);
    const textOnBg = contrast(t.vars['--txt'], t.vars['--bg']);
    return {
      id: t.id,
      ar: t.ar,
      en: t.en,
      textOnPanel,
      mutedOnPanel,
      textOnBg,
      pass: textOnPanel >= 4.5 && mutedOnPanel >= 4.5 && textOnBg >= 4.5
    };
  });
}
