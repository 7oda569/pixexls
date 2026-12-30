// Two things that make the app feel broken when they are missing (req. 345 failure states, 407
// updates): a crash that leaves a blank screen with no explanation, and a new version that never
// tells you it is ready.
import { getLang } from '../core/i18n.js';
import { VERSION } from '../core/status.js';

const L = (ar, en) => (getLang() === 'ar' ? ar : en);

let bar = null;
let lastShown = 0;
let repeats = 0;
// The last errors survive a reload. A crash the person cannot reproduce an hour later is useless to
// them and to us, so the list is written to the device with the version that produced it: the report
// panel then shows what actually happened instead of an empty list.
const SEEN_KEY = 'pixexls.errors.v1';
const SEEN_CAP = 50;
const seen = [];
function loadSeen() {
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
    if (Array.isArray(raw)) for (const e of raw.slice(-SEEN_CAP)) if (e && e.message) seen.push(e);
  } catch { /* private mode or corrupt: start empty */ }
}
function saveSeen() {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen.slice(-SEEN_CAP))); } catch { /* best effort */ }
}
loadSeen();

function ensureBar() {
  if (bar || typeof document === 'undefined') return bar;
  bar = document.createElement('div');
  bar.id = 'health-bar';
  bar.hidden = true;
  document.body.appendChild(bar);
  return bar;
}

function render({ kind, message, actionLabel, onAction, onDismiss }) {
  const el = ensureBar();
  if (!el) return;
  el.hidden = false;
  el.dataset.kind = kind;
  el.innerHTML = '';
  const text = document.createElement('span');
  text.className = 'hb-text';
  text.textContent = message;
  el.appendChild(text);
  if (actionLabel) {
    const b = document.createElement('button');
    b.className = 'hb-action';
    b.id = 'hb-action';
    b.textContent = actionLabel;
    b.addEventListener('click', () => onAction?.());
    el.appendChild(b);
  }
  const x = document.createElement('button');
  x.className = 'hb-close';
  x.id = 'hb-close';
  x.setAttribute('aria-label', L('إغلاق', 'Dismiss'));
  x.textContent = '✕';
  x.addEventListener('click', () => { el.hidden = true; onDismiss?.(); });
  el.appendChild(x);
}

export function dismissBar() {
  if (bar) bar.hidden = true;
}

// A crash says what happened and what is safe, and never covers the app for good: it is a bar,
// not a modal, and the same error repeating does not stack up.
export function reportError(err, { saveFirst = null } = {}) {
  const message = String((err && (err.message || err.reason?.message || err.reason)) || err || 'unknown');
  seen.push({ message: message.slice(0, 300), at: Date.now(), version: VERSION });
  while (seen.length > SEEN_CAP) seen.shift();
  saveSeen();
  const now = Date.now();
  if (now - lastShown < 4000) {
    // A second crash in quick succession must not be swallowed: keep the bar up even when the
    // message is not rewritten (the dedupe is about DOM churn, not about hiding the fact).
    repeats += 1;
    if (bar) bar.hidden = false;
    return;
  }
  lastShown = now;
  repeats = 0;
  render({
    kind: 'error',
    message: L('حصل خطأ غير متوقع — شغلك محفوظ على الجهاز.', 'Something went wrong — your work is saved on this device.'),
    actionLabel: L('احفظ وأعد التحميل', 'Save and reload'),
    onAction: async () => {
      try { await saveFirst?.(); } catch { /* the save is best effort, the reload still helps */ }
      if (typeof location !== 'undefined') location.reload();
    }
  });
}

export function errorsSeen() {
  return seen.slice();
}

// A waiting service worker is a new version ready to run. The user decides when to switch,
// because a reload in the middle of something is their call, not ours.
export function showUpdate({ onApply = null } = {}) {
  render({
    kind: 'update',
    message: L('فيه نسخة جديدة جاهزة.', 'A new version is ready.'),
    actionLabel: L('حدّث دلوقتي', 'Update now'),
    onAction: () => { onApply?.(); dismissBar(); }
  });
}

export function installErrorBoundary({ saveFirst = null } = {}) {
  if (typeof window === 'undefined' || window.__pixexlsHealth) return;
  window.__pixexlsHealth = true;
  window.addEventListener('error', (e) => {
    // Resource errors (a missing image) are not crashes: the layer already reports them.
    if (e && e.target && e.target !== window && e.target.tagName) return;
    reportError(e?.error || e?.message, { saveFirst });
  });
  window.addEventListener('unhandledrejection', (e) => {
    reportError(e?.reason, { saveFirst });
  });
}

export function installUpdateWatcher({ onUpdate = null, everyMs = 30 * 60 * 1000 } = {}) {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return null;
  const check = async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return;
      if (reg.waiting) { onUpdate?.(reg); return; }
      await reg.update();
      if (reg.waiting) onUpdate?.(reg);
    } catch { /* offline or unsupported: nothing to say */ }
  };
  navigator.serviceWorker.ready.then((reg) => {
    if (reg.waiting) onUpdate?.(reg);
    reg.addEventListener?.('updatefound', () => {
      const sw = reg.installing;
      sw?.addEventListener?.('statechange', () => {
        if (sw.state === 'installed' && navigator.serviceWorker.controller) onUpdate?.(reg);
      });
    });
  }).catch(() => {});
  const timer = setInterval(check, everyMs);
  return () => clearInterval(timer);
}

// Apply an update: tell the waiting worker to take over, then reload once it does.
export function applyUpdate(reg, { reload = () => location.reload() } = {}) {
  try {
    if (reg?.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
  } catch { /* older browsers: the reload below still gets the new shell */ }
  if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
    let done = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (done) return;
      done = true;
      reload();
    });
    setTimeout(() => { if (!done) { done = true; reload(); } }, 1500);
    return;
  }
  reload();
}
