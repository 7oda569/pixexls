// Keyboard bindings — one registry for the whole app, with the user's own
// overrides kept in local storage. The defaults are exactly the keys the app
// always listened for, so nothing changes until someone edits a binding.

export const ACTIONS = [
  { id: 'undo', key: 'z', meta: true, ar: 'تراجع', en: 'Undo' },
  { id: 'redo', key: 'y', meta: true, ar: 'إعادة', en: 'Redo' },
  { id: 'save', key: 's', meta: true, ar: 'حفظ المشروع', en: 'Save the project' },
  { id: 'copy', key: 'c', meta: true, ar: 'نسخ التحديد', en: 'Copy the selection' },
  { id: 'cut', key: 'x', meta: true, ar: 'قص التحديد', en: 'Cut the selection' },
  { id: 'paste', key: 'v', meta: true, ar: 'لصق', en: 'Paste' },
  { id: 'invert', key: 'i', meta: true, shift: true, ar: 'عكس التحديد', en: 'Invert the selection' },
  { id: 'selectionToLayer', key: 'j', meta: true, ar: 'التحديد لطبقة جديدة', en: 'Selection to a new layer' },
  { id: 'fill', key: 'f', meta: false, shift: true, ar: 'تعبئة التحديد', en: 'Fill the selection' },
  { id: 'brushSmaller', key: '[', meta: false, ar: 'تصغير الفرشاة', en: 'Smaller brush' },
  { id: 'brushBigger', key: ']', meta: false, ar: 'تكبير الفرشاة', en: 'Bigger brush' },
  { id: 'palette', key: 'k', meta: true, ar: 'كل الأوامر', en: 'All commands' },
  { id: 'duplicateLayer', key: 'd', meta: true, ar: 'تكرار الطبقة', en: 'Duplicate the layer' },
  { id: 'renameLayer', key: 'F2', ar: 'إعادة تسمية الطبقة', en: 'Rename the layer' },
  { id: 'deleteLayer', key: 'Delete', ar: 'حذف الطبقة', en: 'Delete the layer' },
  { id: 'deleteLayerBack', key: 'Backspace', ar: 'حذف الطبقة (Backspace)', en: 'Delete the layer (Backspace)' },
  // Arrow-key nudging is fixed on purpose: it is what every design tool does, and
  // Shift doubles it. The editor lists it but does not let you move it.
  { id: 'nudgeLeft', key: 'ArrowLeft', ar: 'تحريك الطبقة يسار (Shift = ١٠px)', en: 'Nudge layer left (Shift = 10px)', fixed: true },
  { id: 'nudgeRight', key: 'ArrowRight', ar: 'تحريك الطبقة يمين (Shift = ١٠px)', en: 'Nudge layer right (Shift = 10px)', fixed: true },
  { id: 'nudgeUp', key: 'ArrowUp', ar: 'تحريك الطبقة فوق (Shift = ١٠px)', en: 'Nudge layer up (Shift = 10px)', fixed: true },
  { id: 'nudgeDown', key: 'ArrowDown', ar: 'تحريك الطبقة تحت (Shift = ١٠px)', en: 'Nudge layer down (Shift = 10px)', fixed: true }
];

const STORAGE_KEY = 'pixexls.bindings.v1';

const specOf = (a) => ({ key: a.key, meta: !!a.meta, shift: !!a.shift, alt: !!a.alt });

export function defaultBindings() {
  const out = {};
  for (const a of ACTIONS) out[a.id] = specOf(a);
  return out;
}

function readStored() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    return {};
  }
}

function writeStored(map) {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map)); } catch (err) { /* storage off: bindings stay for this session */ }
}

// Current bindings: defaults with the user's overrides on top.
export function loadBindings() {
  const out = defaultBindings();
  const stored = readStored();
  for (const id of Object.keys(out)) {
    const s = stored[id];
    if (s && typeof s.key === 'string' && s.key) out[id] = { key: s.key, meta: !!s.meta, shift: !!s.shift, alt: !!s.alt };
  }
  return out;
}

export function saveBinding(id, spec) {
  const stored = readStored();
  stored[id] = { key: spec.key, meta: !!spec.meta, shift: !!spec.shift, alt: !!spec.alt };
  writeStored(stored);
  return loadBindings();
}

export function resetBinding(id) {
  const stored = readStored();
  delete stored[id];
  writeStored(stored);
  return loadBindings();
}

export function resetAllBindings() {
  try { window.localStorage.removeItem(STORAGE_KEY); } catch (err) { /* ignore */ }
  return loadBindings();
}

export function isCustom(id) {
  const stored = readStored();
  return !!stored[id];
}

// Which action (if any) this keyboard event triggers.
// True when the keystroke belongs to a text field, not to the app.
export function isTypingTarget(e) {
  const el = e && e.target;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true;
}

export function matchAction(e, bindings = loadBindings()) {
  if (!e || !e.key) return null;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const meta = e.ctrlKey || e.metaKey;
  for (const a of ACTIONS) {
    const spec = bindings[a.id];
    if (!spec) continue;
    const specKey = spec.key.length === 1 ? spec.key.toLowerCase() : spec.key;
    if (specKey !== key) continue;
    if (!!spec.meta !== meta) continue;
    // Arrow nudging ignores Shift in matching — Shift only changes the step size.
    if (!a.fixed && !!spec.shift !== !!e.shiftKey) continue;
    if (!!spec.alt !== !!e.altKey) continue;
    return a.id;
  }
  return null;
}

// Turn a keyboard event into a binding spec, or null for a lone modifier.
export function specFromEvent(e) {
  if (!e || !e.key) return null;
  if (['Control', 'Shift', 'Alt', 'Meta', 'CapsLock', 'Tab'].includes(e.key)) return null;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  return { key, meta: e.ctrlKey || e.metaKey, shift: e.shiftKey, alt: e.altKey };
}

export function specLabel(spec) {
  if (!spec) return '';
  const parts = [];
  if (spec.meta) parts.push('Ctrl');
  if (spec.alt) parts.push('Alt');
  if (spec.shift) parts.push('Shift');
  parts.push(spec.key.length === 1 ? spec.key.toUpperCase() : spec.key);
  return parts.join(' + ');
}

// Combos the browser keeps for itself — binding them would look broken.
const RESERVED = [
  { key: 'w', meta: true }, { key: 't', meta: true }, { key: 'n', meta: true },
  { key: 'r', meta: true }, { key: 'l', meta: true }, { key: 'q', meta: true },
  { key: 'n', meta: true, shift: true }, { key: 't', meta: true, shift: true }
];

export function isReserved(spec) {
  if (!spec) return false;
  const key = spec.key.length === 1 ? spec.key.toLowerCase() : spec.key;
  return RESERVED.some((r) => r.key === key && !!r.meta === !!spec.meta && !!r.shift === !!spec.shift);
}

// Which other action already uses this combination (so the editor can move it
// instead of silently leaving two actions on one key).
export function findConflict(id, spec, bindings = loadBindings()) {
  if (!spec) return null;
  const key = spec.key.length === 1 ? spec.key.toLowerCase() : spec.key;
  for (const a of ACTIONS) {
    if (a.id === id) continue;
    const b = bindings[a.id];
    if (!b) continue;
    const bKey = b.key.length === 1 ? b.key.toLowerCase() : b.key;
    if (bKey === key && !!b.meta === !!spec.meta && !!b.shift === !!spec.shift && !!b.alt === !!spec.alt) return a.id;
  }
  return null;
}
