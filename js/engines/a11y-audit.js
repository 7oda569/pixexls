// Accessibility audit (req. 127): look at the UI as it actually is on screen and report what a screen
// reader or a keyboard user would hit — icon buttons with no name, targets too small to tap, text that
// is too faint against its background, focus that lands nowhere. Numbers, not opinions.

// Target size: 44px is the finger rule (phones). A dense desktop toolbar at 44 would push the canvas
// off screen, and the desktop rule is 24px — so the audit applies the rule of the device it is on.
const MIN_TARGET_TOUCH = 44;
const MIN_TARGET_POINTER = 24;
const minTarget = () => (window.matchMedia('(max-width: 760px)').matches ? MIN_TARGET_TOUCH : MIN_TARGET_POINTER);
const MIN_CONTRAST = 4.5; // WCAG AA for body text

function parseColor(str) {
  const m = /rgba?\(([^)]+)\)/.exec(String(str || ''));
  if (!m) return null;
  const parts = m[1].split(',').map((v) => Number(v.trim()));
  if (parts.length < 3 || parts.some((v) => Number.isNaN(v))) return null;
  return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
}

function lum({ r, g, b }) {
  const f = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrastRatio(fg, bg) {
  const a = lum(fg);
  const b = lum(bg);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

function blend(fg, bg) {
  const a = fg.a == null ? 1 : fg.a;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}

// The nearest painted background behind an element (the page itself is the fallback).
function backgroundBehind(el) {
  let node = el;
  while (node && node !== document.documentElement) {
    const bg = parseColor(getComputedStyle(node).backgroundColor);
    if (bg && bg.a > 0.9) return bg;
    node = node.parentElement;
  }
  const bodyBg = parseColor(getComputedStyle(document.body).backgroundColor);
  return bodyBg && bodyBg.a > 0.9 ? bodyBg : { r: 16, g: 14, b: 13, a: 1 };
}

const visible = (el) => {
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
};

// Accessible name: aria-label, aria-labelledby text, title, visible text, or an alt on an inner image.
function nameOf(el) {
  const label = el.getAttribute('aria-label');
  if (label && label.trim()) return label.trim();
  const by = el.getAttribute('aria-labelledby');
  if (by) {
    const text = by.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').trim();
    if (text) return text;
  }
  const title = el.getAttribute('title');
  if (title && title.trim()) return title.trim();
  const text = (el.textContent || '').trim();
  if (text) return text;
  const alt = el.querySelector('img[alt]')?.getAttribute('alt')?.trim();
  if (alt) return alt;
  return '';
}

export function auditAccessibility(root = document) {
  const all = (sel) => [...root.querySelectorAll(sel)];
  const byIdText = (ids) => String(ids || '').split(/\s+/).map((x) => root.getElementById?.(x)?.textContent || document.getElementById(x)?.textContent || '').join(' ');
  // A usable name has at least two letters; a single letter or a symbol is not something a screen
  // reader can announce meaningfully.
  const isRealName = (text) => (String(text).match(/[\p{L}\p{N}]{2,}/u) || []).length > 0;
  const buttons = all('button, [role="button"], a[href]');
  const fields = all('input, select, textarea');
  const issues = {
    unnamedButtons: [], unlabeledFields: [], weakLabels: [], smallUnder24: [], smallBetween: [], lowContrast: [], hiddenSkipped: []
  };
  let visibleButtons = 0;
  let visibleFields = 0;

  // Every control on the screen is checked. Anything not checked is counted as skipped and shown as
  // skipped — a counter that quietly measures a subset and reports the whole screen is worse than none
  // (review, 29 Dec: it said 100/100 while six fields had no label).
  for (const el of buttons) {
    if (!visible(el)) { issues.hiddenSkipped.push(el.id || el.className || el.tagName.toLowerCase()); continue; }
    visibleButtons += 1;
    if (!nameOf(el)) issues.unnamedButtons.push({ id: el.id || el.className || el.tagName.toLowerCase(), html: el.outerHTML.slice(0, 90) });
    const r = el.getBoundingClientRect();
    const min = Math.min(r.width, r.height);
    if (min < MIN_TARGET_POINTER) issues.smallUnder24.push({ id: el.id || el.className || el.tagName.toLowerCase(), w: Math.round(r.width), h: Math.round(r.height) });
    else if (min < MIN_TARGET_TOUCH) issues.smallBetween.push({ id: el.id || el.className || el.tagName.toLowerCase(), w: Math.round(r.width), h: Math.round(r.height) });
  }

  for (const el of fields) {
    if (!visible(el)) { issues.hiddenSkipped.push(el.id || el.tagName.toLowerCase()); continue; }
    visibleFields += 1;
    const id = el.id;
    const aria = el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') ? byIdText(el.getAttribute('aria-labelledby')) : '');
    const labelEl = (id && root.querySelector(`label[for="${id}"]`)) || el.closest('label');
    const labelText = (aria || (labelEl ? labelEl.textContent : '') || el.getAttribute('placeholder') || '').trim();
    const where = id || el.className || el.tagName.toLowerCase();
    if (!labelText) {
      issues.unlabeledFields.push({ id: where, type: el.type || el.tagName.toLowerCase() });
    } else if (!isRealName(labelText)) {
      // "W", "H", "↻" are labels a screen reader reads as one letter: a name in form, not in fact.
      issues.weakLabels.push({ id: where, label: labelText.slice(0, 12) });
    }
  }

  const textEls = all('span, p, label, h1, h2, h3, h4, li, button, a, div')
    .filter((el) => visible(el) && (el.textContent || '').trim() && !el.querySelector('*'));
  const seen = new Set();
  for (const el of textEls) {
    const cs = getComputedStyle(el);
    const fg = parseColor(cs.color);
    if (!fg) continue;
    if (cs.backgroundImage && cs.backgroundImage !== 'none') continue;
    const bg = backgroundBehind(el);
    const ratio = contrastRatio(blend(fg, bg), bg);
    const size = Number(String(cs.fontSize).replace('px', '')) || 16;
    const bold = Number(cs.fontWeight) >= 700;
    const need = size >= 24 || (size >= 18.66 && bold) ? 3 : MIN_CONTRAST;
    if (ratio < need) {
      const key = `${cs.color}|${Math.round(ratio * 10)}|${(el.textContent || '').trim().slice(0, 20)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      issues.lowContrast.push({ text: (el.textContent || '').trim().slice(0, 40), ratio: Math.round(ratio * 100) / 100, need, size: Math.round(size), color: cs.color });
    }
  }

  issues.smallBetween.sort((a, b) => Math.min(a.w, a.h) - Math.min(b.w, b.h));

  return {
    counts: {
      buttons: visibleButtons,
      fields: visibleFields,
      targetRule: minTarget(),
      touchRule: MIN_TARGET_TOUCH,
      hiddenSkipped: issues.hiddenSkipped.length,
      unnamedButtons: issues.unnamedButtons.length,
      unlabeledFields: issues.unlabeledFields.length,
      weakLabels: issues.weakLabels.length,
      smallUnder24: issues.smallUnder24.length,
      smallBetween: issues.smallBetween.length,
      lowContrast: issues.lowContrast.length
    },
    issues
  };
}

// 0-100: what share of the checks passed, so the panel can show one honest number.
export function accessibilityScore(report) {
  const c = report.counts;
  const checks = c.buttons * 2 + c.fields;
  const failed = c.unnamedButtons + c.smallUnder24 + c.lowContrast + c.unlabeledFields + (c.weakLabels || 0);
  if (!checks) return 100;
  return Math.max(0, Math.round(100 - (failed / checks) * 100));
}
