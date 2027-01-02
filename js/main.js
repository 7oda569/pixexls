// Pixexls bootstrap — wires the engines, the store and the UI together.
import { esc } from './ui/ui-kit.js';
import { EventBus } from './core/eventbus.js';
import { Store } from './core/store.js';
import { CanvasView } from './ui/canvas-view.js';
import { AppUI } from './ui/app-ui.js';
import { Shell } from './ui/shell.js';
import { MobileShell } from './ui/mobile.js';
import { setLang, getLang, onLangChange, t as tRaw, n as nRaw, d as dRaw, coverage, LOCALES } from './core/i18n.js';
import { storage } from './engines/storage-engine.js';
import * as videoEngine from './engines/video-engine.js';
import { setMaskNotifier } from './engines/mask-engine.js';
import { payloadFromHash, decodeDoc } from './engines/share-link.js';
import { settingsPayloadFromHash, applySettingsPayload } from './engines/settings-io.js';
import { readZone } from './engines/safe-zones.js';

const els = {
  stage: document.getElementById('stage'),
  wrap: document.getElementById('canvas-wrap'),
  viewCanvas: document.getElementById('view'),
  overlayCanvas: document.getElementById('overlay'),
  toolbar: document.getElementById('toolbar'),
  optionsBar: document.getElementById('options-bar'),
  docName: document.getElementById('doc-name'),
  saveState: document.getElementById('save-state'),
  btnUndo: document.getElementById('btn-undo'),
  btnRedo: document.getElementById('btn-redo'),
  btnLang: document.getElementById('btn-lang'),
  btnMenu: document.getElementById('btn-menu'),
  sheet: document.getElementById('sheet'),
  sheetTitle: document.getElementById('sheet-title'),
  sheetBody: document.getElementById('sheet-body'),
  sheetClose: document.getElementById('sheet-close'),
  scrim: document.getElementById('scrim'),
  toast: document.getElementById('toast'),
  newDocModal: document.getElementById('newdoc-modal'),
  newDocBody: document.getElementById('newdoc-body'),
  zoomIn: document.getElementById('btn-zoom-in'),
  zoomOut: document.getElementById('btn-zoom-out'),
  zoomFit: document.getElementById('btn-zoom-fit'),
  docBadge: document.getElementById('doc-badge'),
  menus: document.getElementById('menubar-menus'),
  sideBody: document.getElementById('side-body'),
  bottomBody: document.getElementById('bottom-body')
};

const bus = new EventBus();
const store = new Store(bus);
const view = new CanvasView({
  store, bus,
  stage: els.stage,
  wrap: els.wrap,
  viewCanvas: els.viewCanvas,
  overlayCanvas: els.overlayCanvas
});

// Language preference survives reloads.
let savedLang = 'ar';
try { savedLang = localStorage.getItem('pixexls:lang') || 'ar'; } catch { savedLang = 'ar'; }
setLang(savedLang);
onLangChange((lang) => {
  try { localStorage.setItem('pixexls:lang', lang); } catch { /* private mode */ }
  els.btnLang.textContent = lang === 'ar' ? 'EN' : lang === 'fr' ? 'FR' : 'ع';
});

const ui = new AppUI({ store, bus, view, els });
const shell = new Shell({ store, bus, ui, view, els });
// The panel layer needs the menu definitions: on a phone the menu bar is hidden and the same rows
// are rendered inside the ☰ panel.
ui.shell = shell;
const mobile = new MobileShell({ store, bus, ui, view, shell });

// The boot skeleton in index.html is what the person sees while this bundle is still arriving. It is
// removed only after the editor has drawn its own chrome, so the two frames never show at once.
const dropBootSkeleton = () => { const b = document.getElementById('boot'); if (b) b.remove(); };
requestAnimationFrame(() => requestAnimationFrame(dropBootSkeleton));

els.zoomIn.addEventListener('click', () => view.zoomAt(1.25));
els.zoomOut.addEventListener('click', () => view.zoomAt(0.8));
els.zoomFit.addEventListener('click', () => view.fit());

setMaskNotifier(() => { if (store.doc) store.bus.emit('doc:changed', store.doc); });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) store.autosave.flush();
});

// Crash recovery (req. 122): if the last session never closed cleanly, offer the
// autosaved document instead of silently dropping the user into it.
const SESSION_KEY = 'pixexls:session';
function sessionWasUnclean() {
  try { return localStorage.getItem(SESSION_KEY) === 'open'; } catch { return false; }
}
// A one-time note that the saved data moved to a newer version. It sits with the other notices
// (under the panels) and can be dismissed; the details stay in «نقل الإعدادات».
let net = null;
let cinematic = null;

function showMigrationNotice(mig) {
  const el = document.createElement('div');
  el.className = 'recovery-banner';
  el.id = 'migration-banner';
  const ar = document.documentElement.lang !== 'en';
  el.innerHTML = `
    <div class="rb-text">${ar ? `بياناتك المحفوظة اتحدّثت من نسخة ${mig.from} لنسخة ${mig.to}. مفيش حاجة اتمسحت.` : `Your saved data moved from version ${mig.from} to ${mig.to}. Nothing was deleted.`}</div>
    <div class="rb-actions"><button class="rb-btn primary" id="mig-ok">${ar ? 'تمام' : 'Got it'}</button></div>`;
  document.body.appendChild(el);
  const refresh = () => window.__pixexls?.ui?.reserveFloaters?.();
  refresh();
  // It says one thing and nothing else: it goes away by itself, and the details stay in settings.
  // A banner that waits for «تمام» is a banner that sits on the canvas until the user works it out.
  const drop = () => { if (el.parentNode) { el.remove(); refresh(); } };
  el.querySelector('#mig-ok').addEventListener('click', drop);
  setTimeout(drop, 6000);
}

function markSession(state) {
  try { localStorage.setItem(SESSION_KEY, state); } catch { /* private mode */ }
}
function showRecoveryBanner(doc) {
  const el = document.createElement('div');
  el.className = 'recovery-banner';
  el.id = 'recovery-banner';
  el.innerHTML = `
    <div class="rb-text">فيه نسخة محفوظة من آخر جلسة: <b>${esc(doc.name || 'بدون اسم')}</b></div>
    <div class="rb-actions">
      <button class="rb-btn primary" id="rb-restore">استرجاع النسخة</button>
      <button class="rb-btn" id="rb-fresh">بداية جديدة</button>
    </div>`;
  document.body.appendChild(el);
  // The banner is docked on the bottom edge: the toast moves up so the two never cover each other,
  // and a panel that is open reserves the banner's height at the end of its scroll.
  const refreshFloats = () => window.__pixexls?.ui?.reserveFloaters?.();
  refreshFloats();
  el.querySelector('#rb-restore').addEventListener('click', () => { el.remove(); refreshFloats(); });
  el.querySelector('#rb-fresh').addEventListener('click', () => {
    store.newDocument({ name: 'تصميم جديد', width: 1080, height: 1080, background: 'transparent' });
    view.setDocument(store.doc);
    view.fit();
    el.remove();
    refreshFloats();
  });
}


// A settings link (#s=…) carries shortcuts and plugins, so a phone can pick them up from a link
// instead of a file. Nothing is applied until the person says yes, and the hash is stripped either
// way so a refresh does not ask again.
function showSettingsLinkBanner(payload) {
  const el = document.createElement('div');
  el.className = 'recovery-banner';
  el.id = 'settings-link-banner';
  el.innerHTML = `
    <div class="rb-text" id="sl-text">اللينك ده فيه إعدادات: اختصارات وإضافات وإعدادات مزوّد AI (بدون المفتاح). أطبّقها؟</div>
    <div class="rb-actions">
      <button class="rb-btn primary" id="sl-apply">طبّق الإعدادات</button>
      <button class="rb-btn" id="sl-ignore">تجاهل</button>
    </div>`;
  document.body.appendChild(el);
  const strip = () => { try { history.replaceState(null, '', location.pathname + location.search); } catch { /* file:// */ } };
  el.querySelector('#sl-ignore').addEventListener('click', () => { strip(); el.remove(); });
  el.querySelector('#sl-apply').addEventListener('click', async () => {
    const text = el.querySelector('#sl-text');
    const actions = el.querySelector('.rb-actions');
    text.textContent = 'بيطبّق…';
    const r = await applySettingsPayload(payload);
    strip();
    if (!r.ok) {
      text.textContent = `اللينك مرفوض: ${r.reason}`;
      actions.innerHTML = '<button class="rb-btn" id="sl-done">تمام</button>';
      el.querySelector('#sl-done').addEventListener('click', () => el.remove());
      return;
    }
    text.textContent = `اتطبّق: ${r.summary.bindings} اختصار · ${r.summary.plugins} إضافة · ${r.summary.palette || 0} لون · ${r.summary.textStyles || 0} ستايل نص · ${r.summary.effectPresets || 0} ستايل تأثير${r.summary.ai ? ' · إعدادات AI' : ''}`;
    actions.innerHTML = '<button class="rb-btn primary" id="sl-done">تمام</button>';
    el.querySelector('#sl-done').addEventListener('click', () => el.remove());
  });
}

async function boot() {
  let doc = null;
  // The saved theme is applied before the first paint so the editor never flashes the wrong palette.
  try {
    const { applyTheme, currentTheme } = await import('./engines/theme.js');
    applyTheme(currentTheme());
  } catch (err) {
    console.warn('[boot] theme', err);
  }
  // Stored data has a version of its own (req. 273): migrate it before anything reads it, and tell
  // the person what happened instead of silently rewriting their data.
  try {
    // The network state and the retry queue (req. 347): started once, at boot, so a save that failed
    // while the device was offline runs again by itself when it comes back.
    try {
      net = await import('./engines/net-state.js');
      net.startNetWatch();
    } catch (err) {
      console.warn('[boot] net watch', err);
    }
    // The cinematic studio's reference manager (a tool of its own). Exposed with the rest of the
    // surface so a test measures the instance the app actually uses, not a second copy of the module.
    try { cinematic = await import('./engines/cinematic-references.js'); } catch (err) { console.warn('[boot] cinematic', err); }
    const { migrateData } = await import('./engines/data-migrations.js');
    const mig = migrateData();
    if (mig.changed) showMigrationNotice(mig);
  } catch (err) {
    console.warn('[boot] data migration', err);
  }
  // The safe zone is a view aid the user turned on last time; bring it back with the document.
  store.setSafeZone(readZone());
  const settingsHash = settingsPayloadFromHash();
  if (settingsHash) showSettingsLinkBanner(settingsHash);
  // A share link beats the last session: the sender meant for this design to open.
  const shared = payloadFromHash();
  if (shared) {
    try {
      doc = await decodeDoc(shared);
      await storage.save(doc, { withThumb: false });
      try { history.replaceState(null, '', location.pathname + location.search); } catch { /* file:// */ }
      setTimeout(() => ui.toast('shareOpened'), 300);
    } catch (err) {
      console.warn('[boot] share link failed', err);
      doc = null;
      setTimeout(() => ui.toast('shareLinkBad'), 300);
    }
  }
  const lastId = doc ? null : storage.lastId();
  if (lastId) {
    try { doc = await storage.load(lastId); } catch (err) { console.warn('[boot] restore failed', err); }
  }
  if (doc) {
    store.setDocument(doc);
  } else {
    store.newDocument({ name: 'تصميم جديد', width: 1080, height: 1080, background: 'transparent' });
  }
  els.docName.value = store.doc.name;
  ui.refreshAll();
  shell.renderSide();
  shell.renderBottom();
  shell.updateStatus();
  mobile.renderEditorTab();
  requestAnimationFrame(() => {
    view.setDocument(store.doc);
    view.fit();
    ui.updateZoomLabel();
  });
  // First visit: one short card with three real actions, shown once.
  try {
    const { needsFirstRun, showFirstRun } = await import('./ui/first-run.js');
    if (needsFirstRun()) {
      showFirstRun({
        store,
        ui,
        onPickTemplate: () => ui.openSheet('templates'),
        onPreview: () => import('./ui/preview.js').then((m) => m.openPreview(store))
      });
    }
  } catch { /* onboarding is a bonus, never a blocker */ }
  if (doc && sessionWasUnclean()) showRecoveryBanner(doc);
  markSession('open');
  // The session counts as clean only after the autosave has actually been written. Marking it
  // first meant the last edit was dropped with no recovery banner. A bfcache pagehide is not a
  // close at all: the page comes back, so the session must stay 'open'.
  const closeClean = async (event) => {
    if (event && event.type === 'pagehide' && event.persisted) return;
    try {
      if (store.autosave && typeof store.autosave.flush === 'function') await store.autosave.flush();
    } catch { /* the flush failing must not leave the session marked clean */ return; }
    markSession('clean');
  };
  window.addEventListener('beforeunload', closeClean);
  window.addEventListener('pagehide', closeClean);
  window.__pixexls = { store, bus, view, ui, shell, mobile, videoEngine, net, cinematic, i18n: { getLang, t: tRaw, n: nRaw, d: dRaw, setLang, coverage, LOCALES } };
  // A brief handed over by the reader tool builds the project once, after the saved document is in
  // place (before that, the restore would overwrite it), then the key is deleted.
  try {
    const { readIncomingSpec, clearIncomingSpec, applyIncomingSpec } = await import('./engines/brief-receiver.js');
    const incoming = readIncomingSpec();
    if (incoming) {
      const r = await applyIncomingSpec(store, incoming.spec);
      clearIncomingSpec();
      view.setDocument(store.doc);
      view.fit();
      ui.refreshAll();
      shell.renderSide();
      shell.renderBottom();
      const ar = getLang() === 'ar';
      ui.toast(ar
        ? `مشروع من البريف: ${r.w}×${r.h} · هامش ${r.margin}px · ${r.colors} لون`
        : `Project from brief: ${r.w}×${r.h} · ${r.margin}px margin · ${r.colors} colours`, true);
    }
  } catch { /* a broken spec must never stop the app from opening */ }
}

boot().catch((err) => {
  console.error('[boot]', err);
  ui.toast('loadFailed');
});

window.addEventListener('error', (e) => {
  console.error('[app error]', e.message);
});

// Offline shell: register the service worker (skipped on file:// and in tests).
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    // A new build must not pass silently: the worker keeps the old version running until every tab closes,
    // so a person could work a whole day on a build that was replaced. The notice appears when one is
    // waiting, and the reload happens on the press.
    navigator.serviceWorker.register('sw.js').then((reg) => {
      import('./engines/sw-update.js').then((m) => {
        const announce = () => m.showUpdateNotice(() => m.applyUpdate(reg));
        m.watchUpdates(reg, announce);
        // A tab left open for hours still learns about a new build.
        setInterval(() => { reg.update().catch(() => {}); }, 30 * 60 * 1000);
      }).catch(() => {});
    }).catch(() => { /* offline shell is a bonus, not a requirement */ });
    // Background sync: the worker asks the page to flush the save queue when the browser
    // has a connection again. Browsers without SyncManager get the plain online event.
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'pixexls:sync') {
        window.dispatchEvent(new CustomEvent('pixexls:flush-queue'));
      }
    });
    window.addEventListener('online', () => {
      window.dispatchEvent(new CustomEvent('pixexls:flush-queue'));
    });
  });
}
