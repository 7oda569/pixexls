// Network state and recovery (req. 346/347).
// Saving is local, so being offline never loses work — but until now the app never said it was
// offline, and a download that failed on a bad connection just failed. This module keeps one
// answer to "is the network usable", tells the UI when it changes, and holds the operations that
// should be retried when it comes back.
const listeners = new Set();
const retries = new Map();
let online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
let probeTimer = null;
let retrySeq = 0;

export function isOnline() {
  return online;
}

export function onNetChange(fn) {
  listeners.add(fn);
  try { fn({ online }); } catch { /* a listener must not break the state */ }
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) {
    try { fn({ online }); } catch { /* ignore */ }
  }
}

// The browser's own flag is optimistic on a captive portal or a dead Wi-Fi, so a failure can
// force a check: one tiny same-origin request decides whether the network is really usable.
async function probe() {
  if (typeof fetch !== 'function') return online;
  try {
    const res = await fetch(`js/core/status.js?ping=${Date.now()}`, { method: 'GET', cache: 'no-store' });
    return !!res && res.ok;
  } catch {
    return false;
  }
}

function setOnline(next) {
  if (next === online) return;
  online = next;
  emit();
  if (online) flushRetries();
}

export function noteNetworkFailure() {
  if (!online) return;
  // A single failure is not proof; ask once before telling the user they are offline.
  probe().then((ok) => { if (!ok) setOnline(false); });
}

export function startNetWatch() {
  if (typeof window === 'undefined' || probeTimer) return;
  window.addEventListener('online', () => { probe().then((ok) => setOnline(ok)); });
  window.addEventListener('offline', () => setOnline(false));
  // While offline, check now and then so recovery is noticed even without the browser event.
  probeTimer = setInterval(async () => {
    if (online) return;
    const ok = await probe();
    if (ok) setOnline(true);
  }, 15000);
}

// Register something that should run again when the connection returns. Returns an id so the
// caller can drop it if it becomes irrelevant.
export function retryOnReconnect(label, fn) {
  const id = `retry-${(retrySeq += 1)}`;
  retries.set(id, { label, fn });
  return id;
}

export function dropRetry(id) {
  retries.delete(id);
}

export function pendingRetries() {
  return [...retries.values()].map((r) => r.label);
}

async function flushRetries() {
  for (const [id, item] of [...retries]) {
    retries.delete(id);
    try { await item.fn(); } catch { /* it will be registered again by its caller if it still matters */ }
  }
}

export function netLabel(ar = true) {
  return online ? (ar ? 'متصل' : 'Online') : (ar ? 'أوفلاين — شغلك بيتحفظ على الجهاز' : 'Offline — your work is saved on this device');
}

// The one visible piece: a pill that only exists while something is worth saying.
export function mountNetPill() {
  if (typeof document === 'undefined' || document.getElementById('net-pill')) return null;
  const el = document.createElement('div');
  el.id = 'net-pill';
  el.hidden = true;
  document.body.appendChild(el);
  let wasOnline = isOnline();
  let hideTimer = null;
  onNetChange(({ online: now }) => {
    const ar = (document.documentElement.lang || 'ar').startsWith('ar');
    if (!now) {
      el.hidden = false;
      el.classList.remove('on');
      el.textContent = netLabel(ar);
    } else if (!wasOnline) {
      // Coming back is worth one short line, then it gets out of the way.
      el.hidden = false;
      el.classList.add('on');
      el.textContent = ar ? 'رجعت الشبكة — بنكمّل' : 'Back online — carrying on';
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { el.hidden = true; }, 2600);
    } else {
      el.hidden = true;
    }
    wasOnline = now;
  });
  return el;
}
