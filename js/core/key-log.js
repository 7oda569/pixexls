// What the app last saw pressed (req. 249 follow-up): a shortcut is only "verified" if the program
// itself can say when it last arrived. A tester who cannot press F2 can still read the panel and see
// the last real press, and the "try it" button in the shortcuts panel waits for the key and reports it.
const KEY = 'pixexls.keylog.v1';
const EVENT = 'pixexls:key';

export function noteKey(actionId) {
  if (!actionId) return null;
  const row = { action: actionId, at: Date.now() };
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}');
    all[actionId] = row.at;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* private mode: the live event below still works */ }
  try { window.dispatchEvent(new CustomEvent(EVENT, { detail: row })); } catch { /* no window */ }
  return row;
}

export function lastKey(actionId) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}');
    return all[actionId] || null;
  } catch {
    return null;
  }
}

export function onKey(cb) {
  if (typeof window === 'undefined') return () => {};
  const handler = (e) => cb(e.detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
