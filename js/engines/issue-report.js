// Issue reporting (req. 391) — a way to tell someone what broke, from inside the app, with the facts
// that make a report usable (version, screen, tool, the last commands, the last errors) attached for
// the person rather than typed by them.
//
// There is no server and no account, so nothing is sent anywhere by itself: the report is written to
// the device, can be copied or downloaded, and the person decides where it goes. That limit is
// printed in the panel and in docs/LIMITS.md — a button that says «اتبعت» and does nothing would be
// the exact kind of promise this project does not allow.
import { VERSION } from '../core/status.js';
import { getLang } from '../core/i18n.js';
import { readLog } from './command-log.js';
import { errorsSeen } from './app-health.js';
import { getMode } from './usage-mode.js';
import { currentTheme } from './theme.js';

const KEY = 'pixexls.issueReports.v1';
const CAP = 20;

export const ISSUE_KINDS = [
  { id: 'bug', ar: 'حاجة مش شغالة', en: 'Something is broken' },
  { id: 'wrong', ar: 'نتيجة غلط', en: 'Wrong result' },
  { id: 'slow', ar: 'بطء أو تهنيج', en: 'Slow or frozen' },
  { id: 'idea', ar: 'طلب ميزة', en: 'Feature request' },
  { id: 'crash', ar: 'لوحة وقعت', en: 'A panel crashed' }
];

const safeGet = (key) => {
  try { return window.localStorage.getItem(key); } catch { return null; }
};
const safeSet = (key, value) => {
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
};

// Everything the app knows about itself at the moment of the report. `includeNames` is off by
// default: the design's name and its layer names are the person's content, not diagnostics.
export function collectContext(store, { includeNames = false, panel = null } = {}) {
  const doc = store?.doc || null;
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const scr = typeof screen !== 'undefined' ? screen : {};
  let storage = null;
  try {
    const used = Object.keys(window.localStorage).reduce((sum, k) => sum + (window.localStorage.getItem(k) || '').length, 0);
    storage = Math.round((used / 1024) * 10) / 10;
  } catch { storage = null; }
  return {
    at: new Date().toISOString(),
    version: VERSION,
    url: typeof location !== 'undefined' ? `${location.origin}${location.pathname}` : '',
    lang: getLang(),
    theme: currentTheme(),
    usageMode: getMode(),
    tool: store?.tool || '',
    panel: panel || '',
    screen: { w: scr.width || 0, h: scr.height || 0, dpr: window.devicePixelRatio || 1 },
    viewport: { w: window.innerWidth || 0, h: window.innerHeight || 0 },
    ua: String(nav.userAgent || '').slice(0, 180),
    online: typeof nav.onLine === 'boolean' ? nav.onLine : null,
    doc: doc ? {
      size: `${doc.width}×${doc.height}`,
      layers: Array.isArray(doc.layers) ? doc.layers.length : 0,
      pages: Array.isArray(doc.pages) ? doc.pages.length : 1,
      name: includeNames ? String(doc.name || '') : undefined,
      layerNames: includeNames ? (doc.layers || []).slice(0, 20).map((l) => l.name || l.type) : undefined
    } : null,
    commands: readLog().slice(0, 12).map((e) => `${e.label}${e.group ? ` (${e.group})` : ''}`),
    // The last errors the app saw, with the version that produced them: five was too few to see a
    // pattern, and the list now survives a reload so the report is not empty by the time it is written.
    errors: errorsSeen().slice(-50).map((e) => new Date(e.at).toISOString().slice(11, 19) + (e.version ? ' [' + e.version + ']' : '') + ' ' + e.message.slice(0, 140)),
    storageKB: storage
  };
}

export function buildReport({ kind = 'bug', what = '', expected = '', steps = '', context, includeNames = false } = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const kindRow = ISSUE_KINDS.find((k) => k.id === kind) || ISSUE_KINDS[0];
  const firstLine = String(what || '').trim().split('\n')[0].slice(0, 70);
  const report = {
    id: `rep-${Date.now().toString(36)}`,
    at: new Date().toISOString(),
    kind,
    kindLabel: ar ? kindRow.ar : kindRow.en,
    what: String(what || '').trim(),
    expected: String(expected || '').trim(),
    steps: String(steps || '').trim(),
    includeNames: !!includeNames,
    context: context || collectContext(null, { includeNames }),
    title: `[${ar ? kindRow.ar : kindRow.en}] ${firstLine || L('بدون عنوان', 'No title')}`,
    lang: ar ? 'ar' : 'en'
  };
  report.body = reportToText(report);
  return report;
}

// Plain text on purpose: it survives a chat app, an email, or a bug tracker's comment box.
// A person reads a date, not an ISO string: local wall clock, same shape as the rest of the app.
function fmtDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso || '');
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function reportToText(report) {
  const c = report.context || {};
  const ar = report.lang !== 'en';
  const L = (a, e) => (ar ? a : e);
  const lines = [];
  lines.push(`${L('نوع البلاغ', 'Report type')}: ${report.kindLabel}`);
  lines.push(`${L('التاريخ', 'When')}: ${fmtDate(report.at)}`);
  lines.push('');
  lines.push(`${L('إيه اللي حصل', 'What happened')}:`);
  lines.push(report.what || L('(فاضي)', '(empty)'));
  if (report.expected) {
    lines.push('');
    lines.push(`${L('إيه اللي كنت متوقعه', 'What I expected')}:`);
    lines.push(report.expected);
  }
  if (report.steps) {
    lines.push('');
    lines.push(`${L('خطوات تعيد المشكلة', 'Steps to repeat')}:`);
    lines.push(report.steps);
  }
  lines.push('');
  lines.push(`--- ${L('بيانات الجهاز والبرنامج (تلقائي)', 'Diagnostics (automatic)')} ---`);
  lines.push(`${L('الإصدار', 'Version')}: ${c.version || '—'}`);
  lines.push(`${L('اللغة', 'Language')}: ${c.lang || '—'} · ${L('الثيم', 'Theme')}: ${c.theme || '—'} · ${L('الوضع', 'Mode')}: ${c.usageMode || '—'}`);
  if (c.tool) lines.push(`${L('الأداة', 'Tool')}: ${c.tool}`);
  if (c.panel) lines.push(`${L('اللوحة', 'Panel')}: ${c.panel}`);
  if (c.viewport) lines.push(`${L('الشاشة', 'Screen')}: ${c.viewport.w}×${c.viewport.h} @${c.screen?.dpr || 1}x · ${L('المقاس', 'Display')}: ${c.screen?.w}×${c.screen?.h}`);
  if (c.doc) lines.push(`${L('التصميم', 'Design')}: ${c.doc.size} · ${c.doc.layers} ${L('طبقة', 'layers')} · ${c.doc.pages} ${L('صفحة', 'page(s)')}${c.doc.name ? ` · «${c.doc.name}»` : ''}`);
  if (c.doc && c.doc.layerNames && c.doc.layerNames.length) lines.push(`${L('أسماء الطبقات', 'Layer names')}: ${c.doc.layerNames.join(' · ')}`);
  if (c.storageKB !== null && c.storageKB !== undefined) lines.push(`${L('حجم البيانات على الجهاز', 'Data stored on this device')}: ${c.storageKB} KB`);
  lines.push(`${L('المتصفح', 'Browser')}: ${c.ua || '—'}`);
  if (c.online !== null && c.online !== undefined) lines.push(`${L('متصل', 'Online')}: ${c.online ? L('أيوه', 'yes') : L('لأ', 'no')}`);
  if (c.url) lines.push(`${L('الصفحة', 'Page')}: ${c.url}`);
  if (c.commands && c.commands.length) {
    lines.push('');
    lines.push(`${L('آخر الأوامر', 'Last commands')}:`);
    c.commands.forEach((x) => lines.push(`  · ${x}`));
  }
  if (c.errors && c.errors.length) {
    lines.push('');
    lines.push(`${L('آخر الأخطاء', 'Last errors')}:`);
    c.errors.forEach((x) => lines.push(`  · ${x}`));
  }
  return lines.join('\n');
}

export function listReports() {
  let raw = null;
  try { raw = JSON.parse(safeGet(KEY) || '[]'); } catch { raw = []; }
  return Array.isArray(raw) ? raw.filter((r) => r && r.id && r.body) : [];
}

export function saveReport(report) {
  const list = listReports().filter((r) => r.id !== report.id);
  list.unshift(report);
  const ok = safeSet(KEY, JSON.stringify(list.slice(0, CAP)));
  return { ok, count: list.slice(0, CAP).length };
}

export function deleteReport(id) {
  const list = listReports().filter((r) => r.id !== id);
  safeSet(KEY, JSON.stringify(list));
  return list;
}

export function clearReports() {
  safeSet(KEY, '[]');
  return [];
}

export function reportFileName(report = {}) {
  const stamp = String(report.at || new Date().toISOString()).replace(/[:.]/g, '-').slice(0, 19);
  return `pixexls-report-${stamp}.txt`;
}

// The download is a plain text file written on the device — no network, no account.
export function downloadReport(report) {
  const blob = new Blob([report.body || reportToText(report)], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = reportFileName(report);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return reportFileName(report);
}

export async function copyReport(report) {
  const text = report.body || reportToText(report);
  try {
    await navigator.clipboard.writeText(text);
    return { ok: true };
  } catch {
    // Clipboard permission can be refused; a textarea the person can copy from still works.
    return { ok: false, text };
  }
}
