// Plugins — user JavaScript that runs in its own sandbox, never in the app (req. 37).
// How the sandbox really works:
//   * the plugin runs in a Worker: a separate thread with no DOM, no localStorage
//     and no window, so it cannot read the editor or the user's storage;
//   * the worker's network entry points (fetch, XHR, WebSocket, EventSource,
//     importScripts, IndexedDB) are removed before the plugin code runs;
//   * a plugin that loops forever is terminated by the timeout instead of freezing
//     the editor, because it is not on the editor's thread;
//   * the plugin never touches the store. It builds a list of operations from a
//     frozen copy of the document, and the editor applies them afterwards with one
//     undo step, validating every field.
// Honest limit: the worker is same-origin and JavaScript cannot truly erase every
// network API, so a determined plugin could rebuild one. The runner stops accidents
// and casual abuse (no DOM, no storage, no fetch, hard timeout), and the panel asks
// for permissions explicitly — it is not a defence against deliberately hostile code.

const PERMISSIONS = {
  'doc:write': { ar: 'تعديل المستند', en: 'Change the document' },
  'doc:read': { ar: 'قراءة المستند', en: 'Read the document' }
};

export const ALLOWED_LAYER_FIELDS = ['x', 'y', 'w', 'h', 'rotation', 'opacity', 'fill', 'color', 'text', 'name', 'visible'];

const RUNTIME = `
// The sandbox has no network and no storage. Some of these are read-only getters in a module worker,
// so each one is removed on its own and a refusal is not fatal.
['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB'].forEach(function (k) {
  try { Object.defineProperty(self, k, { value: undefined, configurable: true, writable: true }); } catch (e) { /* read-only */ }
});
(function () {
  var ops = [];
  var log = [];
  var api = {
    get doc() { return self.__doc; },
    log: function () { log.push(Array.prototype.slice.call(arguments).join(' ')); },
    notify: function (text) { ops.push({ type: 'notify', text: String(text) }); },
    setLayer: function (id, patch) { ops.push({ type: 'setLayer', id: String(id), patch: patch || {} }); },
    addLayer: function (layer) { ops.push({ type: 'addLayer', layer: layer || {} }); },
    deleteLayer: function (id) { ops.push({ type: 'deleteLayer', id: String(id) }); }
  };
  // The plugin's code runs as a module loaded from a blob URL, not through new Function: that keeps
  // the page's Content Security Policy free of 'unsafe-eval'. The trade-off is written in the plugin
  // docs — plugin code is a module body, so a top-level return is a syntax error there.
  self.onmessage = async function (e) {
    var data = e.data || {};
    if (data.__pixexls !== 'run') return;
    self.__doc = data.doc;
    self.pixexls = api;
    var perms = data.permissions || [];
    if (perms.indexOf('doc:write') < 0) {
      api.setLayer = api.addLayer = api.deleteLayer = function () { throw new Error('permission denied: doc:write'); };
    }
    var codeUrl = null;
    try {
      // Wrapped in a function so plugin code written for the old new Function form still works:
      // a top-level return, local vars and the pixexls parameter all behave the same, with no eval.
      var body = 'export default async function (pixexls) {\\n' + data.code + '\\n}';
      codeUrl = URL.createObjectURL(new Blob([body], { type: 'text/javascript' }));
      var mod = await import(codeUrl);
      await mod.default(api);
      self.postMessage({ __pixexls: 'done', ops: ops, log: log });
    } catch (err) {
      self.postMessage({ __pixexls: 'error', message: String(err && err.message || err), ops: ops, log: log });
    } finally {
      if (codeUrl) URL.revokeObjectURL(codeUrl);
    }
  };
  self.postMessage({ __pixexls: 'ready' });
})();
`;

function sandboxDoc(doc) {
  return JSON.parse(JSON.stringify({
    width: doc.width,
    height: doc.height,
    background: doc.background,
    backgroundColor: doc.backgroundColor,
    name: doc.name,
    layers: doc.layers.map((l) => ({
      id: l.id, type: l.type, name: l.name, x: l.x, y: l.y, w: l.w, h: l.h,
      rotation: l.rotation || 0, opacity: l.opacity ?? 1, visible: l.visible !== false,
      fill: l.fill || null, color: l.color || null, text: l.text || null
    }))
  }));
}

// Run one plugin against the current document. Resolves with its operations.
// A Worker is a separate thread, so a plugin that loops forever can be terminated
// instead of freezing the editor.
export function runPlugin(plugin, doc, { timeout = 3000 } = {}) {
  return new Promise((resolve) => {
    if (!plugin || typeof plugin.code !== 'string') { resolve({ ok: false, reason: 'noCode' }); return; }
    if (typeof Worker !== 'function') { resolve({ ok: false, reason: 'noWorker' }); return; }
    const url = URL.createObjectURL(new Blob([RUNTIME], { type: 'text/javascript' }));
    let worker;
    try {
      worker = new Worker(url, { type: 'module' });
    } catch (err) {
      URL.revokeObjectURL(url);
      resolve({ ok: false, reason: 'noWorker' });
      return;
    }
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { worker.terminate(); } catch { /* already gone */ }
      URL.revokeObjectURL(url);
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, reason: 'timeout' }), Math.max(200, timeout));
    worker.onerror = (e) => finish({ ok: false, reason: 'threw', message: String(e.message || 'worker error') });
    worker.onmessage = (e) => {
      const data = e.data || {};
      if (data.__pixexls === 'ready') {
        worker.postMessage({ __pixexls: 'run', code: plugin.code, permissions: plugin.permissions || [], doc: sandboxDoc(doc) });
      } else if (data.__pixexls === 'done') {
        finish({ ok: true, ops: data.ops || [], log: data.log || [] });
      } else if (data.__pixexls === 'error') {
        finish({ ok: false, reason: 'threw', message: data.message, ops: data.ops || [], log: data.log || [] });
      }
    };
  });
}

// Apply a plugin's operations through the store, in one undo step.
export function applyPluginOps(store, ops, label = 'plugin') {
  const applied = { changed: 0, notes: [], rejected: [] };
  const layerIds = new Set(store.doc.layers.map((l) => l.id));
  for (const op of ops || []) {
    if (!op || typeof op !== 'object') continue;
    if (op.type === 'notify') { applied.notes.push(String(op.text || '')); continue; }
    if (op.type === 'setLayer') {
      if (!layerIds.has(op.id)) { applied.rejected.push('setLayer: unknown layer'); continue; }
      const patch = {};
      for (const key of ALLOWED_LAYER_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(op.patch || {}, key)) patch[key] = op.patch[key];
      }
      if (!Object.keys(patch).length) { applied.rejected.push('setLayer: no allowed fields'); continue; }
      store.updateLayer(op.id, patch, { label, coalesce: false, commit: false });
      applied.changed += 1;
      continue;
    }
    if (op.type === 'addLayer') {
      const spec = op.layer || {};
      const type = ['raster', 'shape', 'text', 'path'].includes(spec.type) ? spec.type : 'shape';
      const created = store.addLayer(type, {
        name: String(spec.name || 'Plugin layer').slice(0, 60),
        x: Number(spec.x) || 0,
        y: Number(spec.y) || 0,
        w: Math.max(1, Number(spec.w) || 100),
        h: Math.max(1, Number(spec.h) || 100),
        fill: typeof spec.fill === 'string' ? spec.fill : '#888888',
        text: typeof spec.text === 'string' ? spec.text.slice(0, 500) : ''
      });
      if (created) { layerIds.add(created.id); applied.changed += 1; }
      continue;
    }
    if (op.type === 'deleteLayer') {
      if (!layerIds.has(op.id) || store.doc.layers.length <= 1) { applied.rejected.push('deleteLayer: refused'); continue; }
      store.deleteLayer(op.id);
      layerIds.delete(op.id);
      applied.changed += 1;
      continue;
    }
    applied.rejected.push(`unknown op: ${String(op.type).slice(0, 20)}`);
  }
  // One undo step for the whole plugin run, not one per layer.
  if (applied.changed) store.commit(label, { coalesce: false });
  return applied;
}

// ---------- installed plugins (local to this browser, like the shortcuts) ----------
const STORAGE_KEY = 'pixexls.plugins.v1';

export function listPlugins() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((p) => p && typeof p.id === 'string') : [];
  } catch { return []; }
}

function writePlugins(list) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { /* storage off */ }
  return list;
}

// Install a plugin straight from a link. The file has to be JSON (the same shape the text box
// takes), the host has to allow browser fetches (CORS), and it is capped so a stray link cannot
// push a huge file through. Every failure comes back with its own reason, never a silent no-op.
export async function fetchPlugin(url, opts = {}) {
  const timeoutMs = Number(opts.timeoutMs) || 8000;
  const maxBytes = Number(opts.maxBytes) || 65536;
  let u;
  try { u = new URL(String(url || ''), location.href); } catch { return { ok: false, reason: 'badUrl' }; }
  if (!/^https?:$/.test(u.protocol)) return { ok: false, reason: 'badUrl' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(u.href, { signal: ctrl.signal, credentials: 'omit', mode: 'cors' });
    if (!res.ok) return { ok: false, reason: 'http', status: res.status };
    const text = await res.text();
    if (text.length > maxBytes) return { ok: false, reason: 'tooBig', bytes: text.length };
    let parsed;
    try { parsed = JSON.parse(text); } catch { return { ok: false, reason: 'notJson', bytes: text.length }; }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, reason: 'notPlugin' };
    if (!parsed.code && !parsed.name) return { ok: false, reason: 'notPlugin' };
    return { ok: true, plugin: parsed, bytes: text.length, url: u.href };
  } catch (err) {
    const aborted = String(err?.name || '') === 'AbortError';
    return { ok: false, reason: aborted ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

export function installPlugin(plugin) {
  const list = listPlugins();
  const clean = {
    id: String(plugin.id || `plugin-${Date.now()}`).slice(0, 60),
    name: String(plugin.name || 'إضافة').slice(0, 60),
    version: String(plugin.version || '1.0').slice(0, 20),
    description: String(plugin.description || '').slice(0, 300),
    permissions: Array.isArray(plugin.permissions) ? plugin.permissions.filter((p) => PERMISSIONS[p]) : [],
    code: String(plugin.code || '').slice(0, 20000)
  };
  const at = list.findIndex((p) => p.id === clean.id);
  if (at >= 0) list[at] = clean; else list.push(clean);
  writePlugins(list);
  return clean;
}

export function uninstallPlugin(id) {
  return writePlugins(listPlugins().filter((p) => p.id !== id));
}

// ---------- permission grants (per plugin, remembered on this browser) ----------
const GRANT_KEY = 'pixexls.pluginGrants.v1';

export function grantsFor(id) {
  try {
    const raw = localStorage.getItem(GRANT_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return Array.isArray(map[id]) ? map[id] : [];
  } catch { return []; }
}

export function grantPlugin(id, permissions) {
  try {
    const raw = localStorage.getItem(GRANT_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[id] = [...new Set([...(map[id] || []), ...(permissions || [])])];
    localStorage.setItem(GRANT_KEY, JSON.stringify(map));
  } catch { /* storage off: the grant lasts for this page only */ }
  return grantsFor(id);
}

export function revokeGrant(id) {
  try {
    const raw = localStorage.getItem(GRANT_KEY);
    const map = raw ? JSON.parse(raw) : {};
    delete map[id];
    localStorage.setItem(GRANT_KEY, JSON.stringify(map));
  } catch { /* ignore */ }
  return [];
}

export function missingPermissions(plugin) {
  const granted = grantsFor(plugin.id);
  return (plugin.permissions || []).filter((p) => !granted.includes(p));
}

export function permissionLabel(key, lang = 'ar') {
  const p = PERMISSIONS[key];
  return p ? p[lang] : key;
}

// A tiny example plugin the panel can offer, so the feature is usable immediately.

// A local gallery — ready-made plugins with real code, installable in one click. It is not a public
// marketplace: nothing is downloaded, and each plugin still needs the permissions you grant.
export const PLUGIN_GALLERY = [
  {
    id: 'grid-snap-20',
    name: 'محاذاة على شبكة ٢٠',
    version: '1.0',
    description: 'بيقرّب كل طبقة على أقرب مضاعف لـ٢٠px — تنضيف سريع قبل التسليم.',
    permissions: ['doc:read', 'doc:write'],
    code: `const step = 20;
const snap = (v) => Math.round(v / step) * step;
pixexls.doc.layers.forEach((l) => {
  pixexls.setLayer(l.id, { x: snap(l.x), y: snap(l.y) });
});
pixexls.notify('اتحاذت ' + pixexls.doc.layers.length + ' طبقة على شبكة ' + step);`
  },
  {
    id: 'even-spacing-v',
    name: 'مسافات متساوية (رأسي)',
    version: '1.0',
    description: 'بيوزّع الطبقات من فوق لتحت بمسافات متساوية بنفس الترتيب.',
    permissions: ['doc:read', 'doc:write'],
    code: `const layers = pixexls.doc.layers.slice().sort((a, b) => a.y - b.y);
if (layers.length < 3) { pixexls.notify('محتاج ٣ طبقات على الأقل'); }
else {
  const top = layers[0].y;
  const bottom = layers[layers.length - 1].y + layers[layers.length - 1].h;
  const used = layers.reduce((sum, l) => sum + l.h, 0);
  const gap = Math.max(0, (bottom - top - used) / (layers.length - 1));
  let y = top;
  layers.forEach((l) => { pixexls.setLayer(l.id, { y: Math.round(y) }); y += l.h + gap; });
  pixexls.notify('المسافة بين الطبقات ' + Math.round(gap) + 'px');
}`
  },
  {
    id: 'unify-fill',
    name: 'لون واحد لكل الأشكال',
    version: '1.0',
    description: 'بيوحّد لون كل الأشكال على لون أول شكل — مفيد للـmockup السريع.',
    permissions: ['doc:read', 'doc:write'],
    code: `const shapes = pixexls.doc.layers.filter((l) => l.type === 'shape' && l.fill);
if (!shapes.length) pixexls.notify('مفيش أشكال');
else {
  const color = shapes[0].fill;
  shapes.forEach((l) => pixexls.setLayer(l.id, { fill: color }));
  pixexls.notify('اتوحّد ' + shapes.length + ' شكل على ' + color);
}`
  },
  {
    id: 'margins-40',
    name: 'هوامش ٤٠ من كل ناحية',
    version: '1.0',
    description: 'بيزقّ أي طبقة خارجة عن حدود المستند لجوه بهامش ٤٠px.',
    permissions: ['doc:read', 'doc:write'],
    code: `const m = 40;
const W = pixexls.doc.width, H = pixexls.doc.height;
let fixed = 0;
pixexls.doc.layers.forEach((l) => {
  const x = Math.max(m, Math.min(W - l.w - m, l.x));
  const y = Math.max(m, Math.min(H - l.h - m, l.y));
  if (x !== l.x || y !== l.y) { pixexls.setLayer(l.id, { x, y }); fixed += 1; }
});
pixexls.notify('اتظبطت ' + fixed + ' طبقة')`
  },
  {
    id: 'hide-empty-text',
    name: 'إخفاء النصوص الفاضية',
    version: '1.0',
    description: 'بيخفي أي طبقة نص مافيهاش حروف — تنضيف قبل التصدير.',
    permissions: ['doc:read', 'doc:write'],
    code: `let hidden = 0;
pixexls.doc.layers.forEach((l) => {
  if (l.type === 'text' && !String(l.text || '').trim()) { pixexls.setLayer(l.id, { visible: false }); hidden += 1; }
});
pixexls.notify('اتخبّى ' + hidden + ' نص فاضي')`
  },
  {
    id: 'report-count',
    name: 'تقرير عدد الطبقات',
    version: '1.0',
    description: 'بيقرا المستند بس (من غير أي تعديل) ويقول كام طبقة من كل نوع.',
    permissions: ['doc:read'],
    code: `const by = {};
pixexls.doc.layers.forEach((l) => { by[l.type] = (by[l.type] || 0) + 1; });
pixexls.notify(Object.keys(by).map((k) => k + ': ' + by[k]).join(' · ') || 'مفيش طبقات');`
  }
];

export const SAMPLE_PLUGIN = {
  id: 'demo-scatter',
  name: 'بعترة الطبقات',
  version: '1.0',
  description: 'بيبعتر مواضع كل الطبقات شوية — مثال صغير يوضح شكل الإضافة.',
  permissions: ['doc:read', 'doc:write'],
  code: `const layers = pixexls.doc.layers;
layers.forEach((l, i) => {
  pixexls.setLayer(l.id, { x: Math.max(0, l.x + (i % 2 ? 20 : -20)) });
});
pixexls.notify('اتبعتت ' + layers.length + ' طبقة');`
};
