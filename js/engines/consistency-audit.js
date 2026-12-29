// Consistency audit (req. 350) — the app checking its own surface: duplicate ids, controls with no
// name, menu rows that open nothing, strings that never got translated, and two words used for the
// same thing. It reports what it finds with the count and where; it never "fixes" silently.
import { t, getLang } from '../core/i18n.js';

// One word per idea. The first entry is the word we ship; the rest are drift we look for.
const GLOSSARY = [
  { keep: 'طبقة', avoid: ['لاير', 'ليير'] },
  { keep: 'برومبت', avoid: ['موجّه', 'برومت'] },
  { keep: 'تصميم', avoid: ['ديزاين'] },
  { keep: 'ماسك', avoid: ['قناع'] },
  { keep: 'اللوحة', avoid: ['الكانفس', 'الكانفاس'] }
];

export function duplicateIds(root = document) {
  const seen = new Map();
  root.querySelectorAll('[id]').forEach((el) => {
    const id = el.id;
    if (!id) return;
    seen.set(id, (seen.get(id) || 0) + 1);
  });
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id, n]) => ({ id, count: n }));
}

// A control a screen reader cannot name is a control a person cannot find either.
export function unnamedControls(root = document) {
  const out = [];
  const controls = root.querySelectorAll('button, [role="button"], input:not([type="hidden"]), select, textarea, a[href]');
  for (const el of controls) {
    if (!el.getClientRects().length) continue; // not on screen: the accessibility audit covers those
    const label = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim();
    const labelled = el.id && root.querySelector(`label[for="${el.id}"]`);
    const wrapped = el.closest('label');
    // A field sitting in a row with its own words ("السطوع 42") is named for anyone reading the
    // screen; the audit counts that as a name instead of demanding an aria-label on every input.
    const row = el.closest('.row, .prop-cell, .madjust, .group, .sheet-head, .dock-block');
    const rowText = row ? (row.textContent || '').replace(el.textContent || '', '').trim() : '';
    if (!label && !labelled && !wrapped && rowText.length < 2) {
      out.push({ tag: el.tagName.toLowerCase(), id: el.id || '', cls: (el.className || '').toString().slice(0, 40) });
    }
  }
  return out.slice(0, 20);
}

// Strings that were never translated show up as the key itself.
export function untranslatedText(root = document) {
  const out = new Set();
  const walker = root.createTreeWalker(root.body || root, NodeFilter.SHOW_TEXT);
  const ar = getLang() === 'ar';
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = (node.nodeValue || '').trim();
    if (!text || text.length > 40) continue;
    // A key is ASCII camelCase with no spaces; real UI text is not.
    if (/^[a-z][A-Za-z0-9]{3,}$/.test(text) && t(text) !== text) out.add(text);
  }
  return [...out].slice(0, 15);
}

// Menu rows that point at a panel the app cannot open.
export function deadMenuRows(menuItems, knownSheets) {
  const known = new Set(knownSheets);
  return (menuItems || []).filter((m) => !known.has(m.kind)).map((m) => ({ kind: m.kind, label: m.label }));
}

export function terminologyDrift(text) {
  const hits = [];
  for (const rule of GLOSSARY) {
    for (const word of rule.avoid) {
      const at = String(text || '').indexOf(word);
      if (at !== -1) hits.push({ word, keep: rule.keep });
    }
  }
  return hits;
}

export function auditSurface({ root = document, menuItems = [], knownSheets = [] } = {}) {
  const dups = duplicateIds(root);
  const unnamed = unnamedControls(root);
  const untranslated = untranslatedText(root);
  const dead = deadMenuRows(menuItems, knownSheets);
  const text = (root.body || root).textContent || '';
  const drift = terminologyDrift(text);
  const findings = [
    { id: 'duplicate-ids', ar: 'معرّفات مكررة', en: 'Duplicate ids', items: dups, severity: 'high' },
    { id: 'dead-menu', ar: 'صفوف قائمة بتفتح لا شيء', en: 'Menu rows that open nothing', items: dead, severity: 'high' },
    { id: 'untranslated', ar: 'نصوص مش مترجمة', en: 'Untranslated strings', items: untranslated, severity: 'medium' },
    { id: 'unnamed', ar: 'عناصر من غير اسم', en: 'Controls without a name', items: unnamed, severity: 'medium' },
    { id: 'terminology', ar: 'كلمة واحدة بأكتر من شكل', en: 'One idea, two words', items: drift, severity: 'low' }
  ];
  const high = findings.filter((f) => f.severity === 'high' && f.items.length).length;
  return { findings, high, total: findings.reduce((s, f) => s + f.items.length, 0), ok: high === 0 };
}
