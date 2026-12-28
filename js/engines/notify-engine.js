// Local browser notifications for work that finishes while the tab is in the background.
// There is no server, so this is the honest half of "notifications": the page itself
// raises them. Real push (a message arriving while the app is closed) needs a push
// service and a subscription endpoint, which needs a server — that limit is written down.
const KEY = 'pixexls.notify.v1';

export function supported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function enabled() {
  try { return JSON.parse(window.localStorage.getItem(KEY) || 'null') === true; } catch (err) { return false; }
}

export function permission() {
  if (!supported()) return 'unsupported';
  try { return Notification.permission; } catch (err) { return 'unsupported'; }
}

export function setEnabled(on) {
  try { window.localStorage.setItem(KEY, JSON.stringify(!!on)); return true; } catch (err) { return false; }
}

export async function requestPermission() {
  if (!supported()) return { ok: false, reason: 'unsupported' };
  let p = permission();
  if (p === 'default') {
    try { p = await Notification.requestPermission(); } catch (err) { p = 'denied'; }
  }
  if (p === 'granted') { setEnabled(true); return { ok: true, permission: p }; }
  setEnabled(false);
  return { ok: false, reason: p === 'denied' ? 'denied' : 'default', permission: p };
}

// Only speaks up when it can actually be useful: the tab is hidden and the user opted in.
// Returns what it did so a caller (and a test) can tell "sent" from "nothing to do".
export function notify(title, body = '', options = {}) {
  if (!supported() || !enabled() || permission() !== 'granted') return { sent: false, reason: 'off' };
  const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
  if (!hidden && !options.force) return { sent: false, reason: 'visible' };
  try {
    const n = new Notification(String(title || 'Pixexls'), { body: String(body || ''), tag: options.tag || 'pixexls', silent: !!options.silent });
    n.onclick = () => { try { window.focus(); } catch (err) { /* nothing to focus */ } n.close(); };
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: 'failed' };
  }
}
