// Plugins panel — install, inspect permissions, run, uninstall. The plugin itself
// never runs here: it goes to the worker sandbox and comes back as operations.
import { t, getLang } from '../../core/i18n.js';
import {
  listPlugins, installPlugin, uninstallPlugin, runPlugin, applyPluginOps, fetchPlugin,
  grantsFor, grantPlugin, revokeGrant, missingPermissions, permissionLabel, SAMPLE_PLUGIN, PLUGIN_GALLERY
} from '../../engines/plugin-engine.js';

// The panel rebuilds itself after every run, so the log lives outside the render.
const LOG_LINES = [];

const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

export function pluginsSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const plugins = listPlugins();

  const permChips = (p) => (p.permissions || []).map((key) => {
    const ok = grantsFor(p.id).includes(key);
    return `<span class="chip ${ok ? 'on' : ''}" style="font-size:11px">${permissionLabel(key, ar ? 'ar' : 'en')}${ok ? ' ✓' : ''}</span>`;
  }).join('');

  const rowHtml = (p) => `
    <li data-plugin="${p.id}" style="display:block;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.06)">
      <div class="row" style="gap:6px;align-items:center">
        <b>${esc(p.name)}</b><span class="small-note">v${esc(p.version)}</span>
        <span class="grow"></span>
        <button class="btn primary" data-run="${p.id}">${L('تشغيل', 'Run')}</button>
        <button class="btn" data-del="${p.id}">${L('حذف', 'Remove')}</button>
      </div>
      ${p.description ? `<div class="small-note">${esc(p.description)}</div>` : ''}
      <div class="row wrap" style="gap:4px;margin-top:4px">${permChips(p)}</div>
    </li>`;

  const html = `
    <div class="group">
      <h3>${L('إضافات متثبتة', 'Installed plugins')}</h3>
      ${plugins.length
        ? `<ul class="list-plain">${plugins.map(rowHtml).join('')}</ul>`
        : `<p class="small-note">${L('مفيش إضافات لسه. جرّب المثال تحت.', 'No plugins yet. Try the example below.')}</p>`}
    </div>
    <div class="group">
      <h3>${L('سوق محلي — إضافات جاهزة', 'Local gallery — ready plugins')}</h3>
      <p class="small-note">${L('كودها هنا في البرنامج، مفيش تحميل من نت. كل واحدة بتطلب صلاحية صريحة منك قبل ما تشتغل.', 'Their code ships with the app — nothing is downloaded. Each one asks for a permission you grant.')}</p>
      <ul class="list-plain" id="pl-gallery">
        ${PLUGIN_GALLERY.map((g) => `<li style="display:block;padding:6px 0;border-bottom:1px solid var(--line)">
          <div class="row" style="justify-content:space-between;align-items:center;gap:8px">
            <b>${esc(g.name)}</b>
            <button class="btn" data-gallery="${g.id}">${L('ثبّتها', 'Install')}</button>
          </div>
          <div class="small-note">${esc(g.description)}</div>
          <div class="row wrap" style="gap:4px;margin-top:4px">${permChips(g)}</div>
        </li>`).join('')}
      </ul>
    </div>
    <div class="group">
      <h3>${L('تثبيت إضافة', 'Install a plugin')}</h3>
      <p class="small-note">${L('إضافة = كود JavaScript بياخد نسخة من المستند ويرجّع تعديلات. بتشتغل في Worker معزول: مفيش DOM ولا تخزين ولا شبكة، وأي تعديل لازم صلاحية صريحة منك.', 'A plugin is JavaScript that reads a copy of the document and returns changes. It runs in an isolated worker: no DOM, no storage, no network, and every change needs a permission you grant.')}</p>
      <textarea id="pl-code" class="text" rows="6" style="width:100%;direction:ltr;font-family:monospace;font-size:11px"
        placeholder='${getLang() === 'ar' ? '{"id":"my-plugin","name":"اسم","permissions":["doc:read","doc:write"],"code":"pixexls.notify(\\"أهلاً\\")"}' : '{"id":"my-plugin","name":"demo","permissions":["doc:read","doc:write"],"code":"pixexls.notify(\\"hello\\")"}'}'></textarea>
      <div class="row wrap" style="margin-top:6px">
        <button class="btn primary" id="pl-install">${L('تثبيت من النص', 'Install from text')}</button>
        <button class="btn" id="pl-sample">${L('جرّب المثال الجاهز', 'Install the example')}</button>
      </div>
      <div class="row wrap" style="margin-top:8px;gap:6px">
        <input id="pl-url" class="text" type="url" dir="ltr" placeholder="https://…/plugin.json"
          style="flex:1;min-width:180px;font-family:monospace;font-size:11px" />
        <button class="btn" id="pl-fetch">${L('تثبيت من لينك', 'Install from a link')}</button>
      </div>
      <p class="small-note" id="pl-url-note">${L('اللينك لازم يرجّع ملف JSON (مش صفحة HTML)، والسيرفر لازم يسمح للمتصفح يقراه (CORS). الحد ٦٤KB ومهلة ٨ ثواني.', 'The link has to return a JSON file (not an HTML page), and the host has to allow browser fetches (CORS). Cap 64KB, 8s timeout.')}</p>
    </div>
    <div class="group">
      <h3>${L('سجل التشغيل', 'Run log')}</h3>
      <pre id="pl-log" class="small-note" style="white-space:pre-wrap;direction:ltr;margin:0"></pre>
    </div>
    <div class="group" id="pl-ask" hidden>
      <h3>${L('صلاحية مطلوبة', 'Permission needed')}</h3>
      <p class="small-note" id="pl-ask-text"></p>
      <div class="row wrap">
        <button class="btn primary" id="pl-allow">${L('اسمح وشغّل', 'Allow and run')}</button>
        <button class="btn" id="pl-deny">${L('إلغاء', 'Cancel')}</button>
      </div>
    </div>`;

  const bind = (root) => {
    const logEl = root.querySelector('#pl-log');
    // The log carries plugin names, file names and error text — all user text. It is written with
    // textContent only: this line was the fourth injection of the night because the first render of
    // the panel went through innerHTML while every later line did not.
    const paintLog = () => {
      if (logEl) logEl.textContent = LOG_LINES.length ? LOG_LINES.slice(-12).join('\n') : L('لسه مفيش تشغيل.', 'Nothing has run yet.');
    };
    paintLog();
    const log = (line) => {
      LOG_LINES.push(String(line));
      paintLog();
    };
    let pending = null;

    const runOne = async (plugin) => {
      const missing = missingPermissions(plugin);
      if (missing.length) {
        pending = plugin;
        const ask = root.querySelector('#pl-ask');
        const askText = root.querySelector('#pl-ask-text');
        if (askText) askText.textContent = `${plugin.name}: ${missing.map((m) => permissionLabel(m, ar ? 'ar' : 'en')).join(' · ')}`;
        if (ask) ask.hidden = false;
        return;
      }
      log(`${L('بيشغّل', 'Running')} ${plugin.name}…`);
      const r = await runPlugin(plugin, store.doc, { timeout: 4000 });
      if (!r.ok) {
        log(r.reason === 'timeout'
          ? L('اتقفل بالتايم أوت (٤ ثواني) — الإضافة دخلت في حلقة.', 'Stopped by the timeout (4s) — the plugin looped.')
          : `${L('فشل', 'Failed')}: ${r.message || r.reason}`);
        return;
      }
      const applied = applyPluginOps(store, r.ops, `plugin:${plugin.name}`);
      (r.log || []).forEach((line) => log(`· ${line}`));
      applied.notes.forEach((note) => { log(`→ ${note}`); if (handlers.toast) handlers.toast(note); });
      log(L(`تم: ${applied.changed} تغيير`, `Done: ${applied.changed} change(s)`) +
        (applied.rejected.length ? ` · ${L('مرفوض', 'rejected')}: ${applied.rejected.length}` : ''));
      handlers.refresh?.();
    };

    root.querySelectorAll('[data-run]').forEach((btn) => btn.addEventListener('click', () => {
      const plugin = listPlugins().find((p) => p.id === btn.dataset.run);
      if (plugin) runOne(plugin);
    }));

    root.querySelectorAll('[data-del]').forEach((btn) => btn.addEventListener('click', () => {
      uninstallPlugin(btn.dataset.del);
      revokeGrant(btn.dataset.del);
      handlers.refresh?.();
    }));

    root.querySelector('#pl-allow')?.addEventListener('click', async () => {
      if (!pending) return;
      grantPlugin(pending.id, pending.permissions);
      const plugin = pending;
      pending = null;
      const ask = root.querySelector('#pl-ask');
      if (ask) ask.hidden = true;
      await runOne(plugin);
    });

    root.querySelector('#pl-deny')?.addEventListener('click', () => {
      pending = null;
      const ask = root.querySelector('#pl-ask');
      if (ask) ask.hidden = true;
      log(L('اتلغى — الإضافة ماشتغلتش.', 'Cancelled — the plugin did not run.'));
    });

    root.querySelector('#pl-install')?.addEventListener('click', () => {
      const text = (root.querySelector('#pl-code')?.value || '').trim();
      if (!text) { log(L('الصق كود الإضافة الأول.', 'Paste the plugin first.')); return; }
      try {
        const parsed = JSON.parse(text);
        const clean = installPlugin(parsed);
        log(`${L('اتثبتت', 'Installed')}: ${clean.name} v${clean.version}`);
        handlers.refresh?.();
      } catch (err) {
        log(`${L('النص مش JSON سليم', 'Not valid JSON')}: ${String(err.message).slice(0, 60)}`);
      }
    });

    const urlReason = (r) => ({
      badUrl: L('اللينك مش صالح (لازم http/https)', 'Not a valid link (http/https only)'),
      http: L(`السيرفر رجّع خطأ ${r.status || ''}`, `Server returned ${r.status || 'an error'}`),
      notJson: L('اللي رجع مش JSON — يمكن اللينك صفحة مش ملف', 'That is not JSON — the link may be a page, not a file'),
      notPlugin: L('الـJSON مش شكل إضافة (محتاج name أو code)', 'That JSON is not a plugin (needs name or code)'),
      tooBig: L(`الملف كبير: ${r.bytes} بايت (الحد ٦٥٥٣٦)`, `File too big: ${r.bytes} bytes (cap 65536)`),
      timeout: L('السيرفر ماردّش في ٨ ثواني', 'No answer within 8s'),
      network: L('مفيش وصول للّينك (شبكة أو CORS)', 'Could not reach the link (network or CORS)')
    }[r.reason] || r.reason);

    root.querySelector('#pl-fetch')?.addEventListener('click', async () => {
      const btn = root.querySelector('#pl-fetch');
      const raw = (root.querySelector('#pl-url')?.value || '').trim();
      if (!raw) { log(L('حط لينك الأول.', 'Paste a link first.')); return; }
      btn.disabled = true;
      log(L(`بيحمّل ${raw} …`, `Fetching ${raw} …`));
      const res = await fetchPlugin(raw);
      btn.disabled = false;
      if (!res.ok) {
        log(`${L('فشل التحميل', 'Fetch failed')}: ${urlReason(res)}`);
        store.bus.emit('toast', urlReason(res), false);
        return;
      }
      const clean = installPlugin(res.plugin);
      log(`${L('اتثبتت من لينك', 'Installed from link')}: ${clean.name} v${clean.version} (${res.bytes} بايت)`);
      store.bus.emit('toast', `اتثبتت: ${clean.name}`, true);
      handlers.refresh?.();
    });

    root.querySelectorAll('[data-gallery]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = PLUGIN_GALLERY.find((g) => g.id === btn.dataset.gallery);
        if (!item) return;
        // installPlugin returns the saved plugin, not an {ok} result: reading .ok made a successful
        // install report "installFailed" (in English) while the log said it was installed.
        let res = null;
        let failure = '';
        try { res = installPlugin(item); } catch (err) { failure = String((err && err.message) || err); }
        const installed = !!res && !!res.id;
        log(`${L('اتثبتت', 'Installed')}: ${item.name} v${item.version}`);
        store.bus.emit('toast', installed
          ? L(`اتثبتت: ${item.name}`, `Installed: ${item.name}`)
          : L(`التثبيت فشل${failure ? ': ' + failure : ''}`, `Install failed${failure ? ': ' + failure : ''}`), installed);
        handlers.refresh?.();
      });
    });
    root.querySelector('#pl-sample')?.addEventListener('click', () => {
      const clean = installPlugin(SAMPLE_PLUGIN);
      log(`${L('اتثبتت', 'Installed')}: ${clean.name} v${clean.version}`);
      handlers.refresh?.();
    });
  };

  return { title: L('الإضافات', 'Plugins'), html, bind };
}
