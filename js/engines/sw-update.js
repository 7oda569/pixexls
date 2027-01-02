// «فيه نسخة جديدة» — the service worker keeps the old version running until every tab is closed, so a
// person can spend a whole day on a build that was replaced hours ago. This watches the registration and
// says so, with one button that takes the new version and reloads. Nothing updates behind the person's
// back: the reload happens on their press, never on a timer.
export const UPDATE_EVENT = 'pixexls:update-ready';

// The one visible piece. It only exists while there is a new version waiting, and it never covers the
// canvas: it sits where the network pill sits, above the tools.
export function showUpdateNotice(onApply, ar = true) {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById('update-pill');
  if (!el) {
    el = document.createElement('div');
    el.id = 'update-pill';
    el.className = 'net-pill on';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.style.cssText = 'position:fixed;top:104px;left:50%;transform:translateX(-50%);z-index:var(--z-float,80);'
      + 'display:flex;gap:8px;align-items:center;flex-wrap:nowrap;padding:4px 8px;border-radius:999px;line-height:1.2;'
      + 'background:#1d2438;border:1px solid #3b4a6b;color:#dbe4ff;font-size:12px;'
      + 'white-space:nowrap;max-width:calc(100vw - 24px)';
    document.body.appendChild(el);
  }
  el.innerHTML = '';
  const text = document.createElement('span');
  text.textContent = ar ? 'نسخة جديدة' : 'New version';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.id = 'update-apply';
  btn.textContent = ar ? 'حدّث' : 'Update';
  // .btn carries a tall minimum for the toolbar; inside a one-line pill it has to be a small button.
  btn.style.cssText = 'height:22px;min-height:0;padding:0 10px;font-size:12px;line-height:20px;border-radius:999px';
  btn.addEventListener('click', () => { btn.disabled = true; onApply(); });
  el.appendChild(text);
  el.appendChild(btn);
  return el;
}

export function hideUpdateNotice() {
  document.getElementById('update-pill')?.remove();
}

// Ask the new worker to take over, then reload once it does. The reload is the only way to run the new
// code, and it happens after the press that asked for it.
export function applyUpdate(registration, win = window) {
  const waiting = registration && registration.waiting;
  if (!waiting) { win.location.reload(); return; }
  let reloaded = false;
  const reload = () => { if (!reloaded) { reloaded = true; win.location.reload(); } };
  navigator.serviceWorker?.addEventListener('controllerchange', reload, { once: true });
  waiting.postMessage({ type: 'SKIP_WAITING' });
  // A worker that never answers must not leave the button doing nothing.
  win.setTimeout(reload, 3000);
}

// Watch a registration: a worker that finishes installing while another one is already in charge is a new
// version. Returns a stop function so a test (or a teardown) can detach cleanly.
export function watchUpdates(registration, onReady, win = window) {
  if (!registration) return () => {};
  const seen = new Set();
  const check = (worker) => {
    if (!worker || seen.has(worker)) return;
    seen.add(worker);
    const announce = () => {
      if (win.navigator.serviceWorker && win.navigator.serviceWorker.controller) onReady(registration);
    };
    if (worker.state === 'installed') announce();
    else worker.addEventListener('statechange', () => { if (worker.state === 'installed') announce(); });
  };
  check(registration.waiting);
  check(registration.installing);
  const onFound = () => check(registration.installing);
  registration.addEventListener('updatefound', onFound);
  return () => registration.removeEventListener('updatefound', onFound);
}
