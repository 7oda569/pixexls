// Themes (req. 160) — the editor's own palette, not the design's. Each theme is a set of CSS
// variables, applied on the root element and remembered. A theme is only offered if the screen it
// paints is readable, and "readable" is measured on the real surface: every visible piece of text,
// against the colour it is actually painted on. A hand-picked table of five pairs can pass while a
// button label sits at 2:1, so the audit walks the screen instead of trusting a list.
const KEY = 'pixexls.theme.v1';

export const THEMES = [
  {
    id: 'dark',
    ar: 'داكن (افتراضي)',
    en: 'Dark (default)',
    vars: {
      '--bg': '#100e0d', '--panel': '#191614', '--panel-2': '#221e1b', '--panel-3': '#2b2521', '--line': '#332c26',
      '--txt': '#f4efe8', '--muted': '#a89a8b', '--accent': '#e8b464', '--accent-2': '#c98a3f',
      '--stage': '#0b0a09',
      // The purple is a second accent, and it needs a light and a dark variant per theme: the light
      // purple that reads on a dark panel is invisible on a cream one.
      '--purple': '#8b5cf6', '--purple-2': '#a78bfa', '--purple-dim': '#6d4bd6',
      '--bar-1': '#1a1428', '--bar-2': '#120e1c', '--search-bg': '#0f0b1a',
      // Text drawn ON the accent (and on the purple): dark ink on gold, white on deep purple.
      '--on-accent': '#231a10', '--on-purple': '#ffffff',
      // Filled purple buttons carry white text, so they are deeper than the purple used for links.
      '--purple-btn-1': '#6d4bd6', '--purple-btn-2': '#5b3bbd',
      // Form fields carry their own three colours, and they travel with the theme: a fill that is
      // fixed dark while the typed text follows the theme was unreadable on the light theme (1.13:1).
      // Measured per theme — placeholder/fill, typed text/fill, border/fill, border/panel.
      '--field-fill': '#2a2420', '--field-line': '#7a6c5d', '--field-ph': '#a89a8b',
      // Status badges carry words, so their ink travels with the theme: the green that reads on a dark
      // panel measured 1.65:1 on the light one and 1.56:1 on paper.
      '--ok-ink': '#6fd18a', '--warn-ink': '#e8b464', '--danger-ink': '#ff8f84'
    }
  },
  {
    id: 'light',
    ar: 'فاتح',
    en: 'Light',
    vars: {
      '--bg': '#f4f1ec', '--panel': '#ffffff', '--panel-2': '#f0ece5', '--panel-3': '#e4ded4', '--line': '#cfc6b8',
      '--txt': '#1d1a17', '--muted': '#5d5449', '--accent': '#8a5a12', '--accent-2': '#6d4710',
      '--stage': '#d9d3c8',
      '--purple': '#6d28d9', '--purple-2': '#5b21b6', '--purple-dim': '#4c1d95',
      '--bar-1': '#fbf8f3', '--bar-2': '#efeae1', '--search-bg': '#ffffff',
            '--on-accent': '#ffffff', '--on-purple': '#ffffff',
      '--purple-btn-1': '#5b21b6', '--purple-btn-2': '#4c1d95',
      '--field-fill': '#fbf9f5', '--field-line': '#8a7f73', '--field-ph': '#5d5449',
      '--ok-ink': '#14603a', '--warn-ink': '#7a4a00', '--danger-ink': '#a12a1e'
    }
  },
  {
    id: 'midnight',
    ar: 'أزرق ليلي',
    en: 'Midnight',
    vars: {
      '--bg': '#0b1020', '--panel': '#121a2e', '--panel-2': '#18233c', '--panel-3': '#1f2c49', '--line': '#2b3a5c',
      '--txt': '#eaf0ff', '--muted': '#9fb0cf', '--accent': '#7aa2ff', '--accent-2': '#4f7ae0',
      '--stage': '#070c18',
      '--purple': '#6f8ff0', '--purple-2': '#9db8ff', '--purple-dim': '#4f6ad0',
      '--bar-1': '#111c34', '--bar-2': '#0b1526', '--search-bg': '#0c1425',
      '--on-accent': '#0b1020', '--on-purple': '#ffffff',
      '--purple-btn-1': '#4658b8', '--purple-btn-2': '#3f4fa8',
      '--field-fill': '#1d2a45', '--field-line': '#63799f', '--field-ph': '#9fb0cf',
      '--ok-ink': '#7ee2a8', '--warn-ink': '#9db8ff', '--danger-ink': '#ff9a90'
    }
  },
  {
    id: 'sepia',
    ar: 'ورقي',
    en: 'Paper',
    vars: {
      '--bg': '#efe7d7', '--panel': '#faf5e9', '--panel-2': '#f0e8d6', '--panel-3': '#e3d8c1', '--line': '#cbbda1',
      '--txt': '#2a2118', '--muted': '#5f5140', '--accent': '#8a5a12', '--accent-2': '#6b4409',
      '--stage': '#ded3bd',
      '--purple': '#6d28d9', '--purple-2': '#5b21b6', '--purple-dim': '#4c1d95',
      '--bar-1': '#f8f2e4', '--bar-2': '#eee5d3', '--search-bg': '#fffdf6',
            '--on-accent': '#ffffff', '--on-purple': '#ffffff',
      '--purple-btn-1': '#5b21b6', '--purple-btn-2': '#4c1d95',
      '--field-fill': '#fffdf6', '--field-line': '#8a7a5e', '--field-ph': '#5f5140',
      '--ok-ink': '#175c36', '--warn-ink': '#6b4409', '--danger-ink': '#93231a'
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

// ---------- measuring the real screen ----------
// Everything below reads computed styles off the live document. It never guesses a colour from the
// palette: a hardcoded #171226 in a stylesheet is invisible in a variable table, which is exactly how
// a dark menubar survived into the light theme.

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));

function parseColor(value) {
  const s = String(value || '').trim();
  if (!s || s === 'transparent' || s === 'none') return null;
  let m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) {
    const h = m[1];
    if (h.length === 3) return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16), a: 1 };
    if (h.length === 6) return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
    if (h.length === 8) return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: parseInt(h.slice(6, 8), 16) / 255 };
    return null;
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (parts.length < 3 || parts.slice(0, 3).some((n) => !Number.isFinite(n))) return null;
    return { r: clamp(parts[0]), g: clamp(parts[1]), b: clamp(parts[2]), a: parts.length > 3 && Number.isFinite(parts[3]) ? Math.max(0, Math.min(1, parts[3])) : 1 };
  }
  return null;
}

const hexOf = (c) => `#${[c.r, c.g, c.b].map((v) => clamp(v).toString(16).padStart(2, '0')).join('')}`;

function over(fg, bg) {
  const a = fg.a ?? 1;
  if (a >= 1) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}

// The colours a text element is actually painted on: the nearest painted background walking up, and
// for a gradient every stop in it — the worst stop is what a person reads.
function paintedBackgrounds(el) {
  const stops = [];
  let node = el;
  let guard = 0;
  while (node && node.nodeType === 1 && guard < 40) {
    guard += 1;
    const cs = getComputedStyle(node);
    const img = cs.backgroundImage;
    if (img && img !== 'none') {
      // A gradient with a transparent stop is decoration drawn over the element's own background —
      // the select arrow, a shine, a fade. Treating its stops as the background turned a 13:1 label
      // into a false 2.4:1, so only a full-bleed gradient counts as what the text sits on.
      const decorative = /transparent|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)/i.test(img);
      const tokens = img.match(/rgba?\([^)]+\)|#[0-9a-f]{3,8}/gi) || [];
      const cols = tokens.map(parseColor).filter(Boolean);
      if (!decorative && cols.length) {
        stops.push(...cols);
        break;
      }
    }
    const bg = parseColor(cs.backgroundColor);
    if (bg && bg.a > 0) {
      stops.push(bg);
      if (bg.a >= 1) break;
    }
    node = node.parentElement;
  }
  if (!stops.length) {
    const body = parseColor(getComputedStyle(document.body).backgroundColor);
    return body ? [body] : [{ r: 16, g: 14, b: 13, a: 1 }];
  }
  // Composite anything translucent onto what is behind it, so an overlay row is measured as painted.
  const out = [];
  let behind = parseColor(getComputedStyle(document.body).backgroundColor) || { r: 16, g: 14, b: 13, a: 1 };
  for (let i = stops.length - 1; i >= 0; i -= 1) {
    behind = over(stops[i], behind);
    out.push(behind);
  }
  return out;
}

function ownText(el) {
  for (const node of el.childNodes) {
    if (node.nodeType === 3 && node.textContent.trim().length > 1) return true;
  }
  return false;
}

function labelOf(el) {
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 34);
  const id = el.id ? `#${el.id}` : '';
  const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
  const aria = el.getAttribute && el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label')}]` : '';
  return `${text || aria || el.tagName.toLowerCase()}${id || cls ? ` (${el.tagName.toLowerCase()}${id}${cls})` : ''}`;
}

// A control that is only a glyph: an icon button, a "+" tab, an arrow. Its ink is the icon, and a
// word-only scan walked straight past it — which is exactly how a 2.8:1 "+" survived a clean report.
const CONTROL_SELECTOR = 'button, [role="button"], a, input, select, textarea, label, summary, [aria-label], [tabindex]';

function iconOnly(el) {
  if (ownText(el)) return false;
  if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return true;
  if (el.querySelector('svg, img, canvas')) return true;
  const before = getComputedStyle(el, '::before');
  const after = getComputedStyle(el, '::after');
  const draws = (cs) => cs && cs.content && cs.content !== 'none' && cs.content !== 'normal' && cs.content !== '""';
  return draws(before) || draws(after) || !!el.getAttribute('aria-label');
}

function pseudoInk(el) {
  const out = [];
  for (const which of ['::before', '::after']) {
    const cs = getComputedStyle(el, which);
    const content = cs.content;
    if (!content || content === 'none' || content === 'normal' || content === '""') continue;
    const ink = parseColor(cs.color);
    if (ink && ink.a > 0) out.push({ ink, label: `${labelOf(el)} ${which}` });
  }
  return out;
}

function ratioOn(ink, backgrounds) {
  let worst = null;
  for (const bg of backgrounds) {
    const ratio = contrast(hexOf(over(ink, bg)), hexOf(bg));
    if (ratio === null) continue;
    if (!worst || ratio < worst.ratio) worst = { ratio, bg };
  }
  return worst;
}

function visibleBox(el) {
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return null;
  return rect;
}

// Every visible piece of text AND every visible icon/control on the screen, measured against what it
// sits on. Text needs 4.5:1 (WCAG AA); an icon or a control's glyph needs 3:1 (WCAG non-text).
export function measureSurface({ root = document } = {}) {
  const doc = root.ownerDocument || document;
  const scope = root.body || doc.body;
  if (!scope) return { min: null, below: [], measured: 0, icons: { min: null, below: [], measured: 0 }, pass: false };
  const text = [];
  const icons = [];
  const seen = new Set();
  const push = (bucket, row) => {
    const key = `${row.label}|${row.ratio}`;
    if (seen.has(key)) return;
    seen.add(key);
    bucket.push(row);
  };

  for (const el of scope.querySelectorAll('*')) {
    if (el.closest('[aria-hidden="true"], [hidden], script, style')) continue;
    if (!visibleBox(el)) continue;
    const cs = getComputedStyle(el);
    const fg = parseColor(cs.color);
    if (!fg || fg.a === 0) continue;
    const bgs = paintedBackgrounds(el);
    const isText = ownText(el);
    const isControl = el.matches?.(CONTROL_SELECTOR);
    if (!isText && !isControl && !(el.tagName === 'svg')) continue;
    if (isText) {
      const worst = ratioOn(fg, bgs);
      if (worst) push(text, { label: labelOf(el), ratio: worst.ratio, on: hexOf(worst.bg), ink: hexOf(over(fg, worst.bg)), kind: 'text' });
      continue;
    }
    // No words of its own: it is a glyph, an icon or a field, and its ink is still read.
    if (el.tagName === 'svg' && el.parentElement) {
      // The svg's stroke is currentColor from its parent; the parent is what a person sees.
      const parentFg = parseColor(getComputedStyle(el.parentElement).color);
      if (parentFg) {
        const worst = ratioOn(parentFg, paintedBackgrounds(el.parentElement));
        if (worst) push(icons, { label: `${labelOf(el.parentElement)} svg`, ratio: worst.ratio, on: hexOf(worst.bg), kind: 'icon' });
      }
      continue;
    }
    if (iconOnly(el)) {
      const worst = ratioOn(fg, bgs);
      if (worst) push(icons, { label: labelOf(el), ratio: worst.ratio, on: hexOf(worst.bg), ink: hexOf(over(fg, worst.bg)), kind: 'icon' });
      for (const pseudo of pseudoInk(el)) {
        const pw = ratioOn(pseudo.ink, bgs);
        if (pw) push(icons, { label: pseudo.label, ratio: pw.ratio, on: hexOf(pw.bg), kind: 'icon' });
      }
    }
  }

  text.sort((a, b) => a.ratio - b.ratio);
  icons.sort((a, b) => a.ratio - b.ratio);
  const textBelow = text.filter((r) => r.ratio < 4.5);
  const iconsBelow = icons.filter((r) => r.ratio < 3);
  return {
    min: text.length ? text[0].ratio : null,
    measured: text.length,
    below: textBelow,
    worst: text.slice(0, 3),
    icons: {
      min: icons.length ? icons[0].ratio : null,
      measured: icons.length,
      below: iconsBelow,
      worst: icons.slice(0, 3)
    },
    pass: textBelow.length === 0 && iconsBelow.length === 0
  };
}

// Measures every theme on the screen as it is right now, then puts the chosen theme back.
export function auditLiveSurface({ root = document } = {}) {
  const before = currentTheme();
  const out = [];
  for (const t of THEMES) {
    applyTheme(t.id);
    const m = measureSurface({ root });
    out.push({ id: t.id, ar: t.ar, en: t.en, ...m, pass: m.pass });
  }
  applyTheme(before);
  return out;
}
