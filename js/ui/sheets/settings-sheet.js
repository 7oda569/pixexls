// Settings file panel — carry your shortcuts, plugins and AI setup to another device.
import { getLang } from '../../core/i18n.js';
import { exportSettings, importSettings, settingsFileName, buildSettingsLink } from '../../engines/settings-io.js';
import { exportLog, importLog, logFileName, readLog, clearLog } from '../../engines/command-log.js';
import { PROVIDERS, readPrefs, writePrefs, modelFor, testConnection, readLog as readAiLog, clearLog as clearAiLog, providerById } from '../../engines/text-provider.js';
import { pushState, pushStatus, enablePush, disablePush, currentSubscription, enqueueNotification, requestBackgroundSync, ensureFreshSubscription, writePushError } from '../../engines/push-engine.js';
import { readSpacePrefs, saveSpacePrefs, resetSpacePrefs, FACE_SPACES } from '../../engines/face-swap-engine.js';
import { supported as notifySupported, permission as notifyPermission, requestPermission, enabled as notifyEnabled, setEnabled as setNotifyEnabled } from '../../engines/notify-engine.js';
import { migrationReport, migrateData } from '../../engines/data-migrations.js';

// Codes come from push-engine; the panel says them in words a person can act on.
const PUSH_REASONS = {
  unsupported: ['المتصفح ده مش بيدعم Web Push', 'this browser has no Web Push'],
  notConfigured: ['السيرفر مش متظبط', 'the server is not configured'],
  denied: ['الإذن مرفوض من إعدادات المتصفح', 'blocked in the browser settings'],
  notGranted: ['الإذن مااتمنحش', 'permission was not granted'],
  permissionTimeout: ['نافذة الإذن مافتتحتش أو ماردّتش — افتح إعدادات الموقع واسمح بالإشعارات', 'the permission prompt never answered — allow notifications from the site settings'],
  noWorker: ['الـService Worker مش جاهز لسه', 'the service worker is not ready yet'],
  subscribeFailed: ['المتصفح رفض يعمل اشتراك', 'the browser refused the subscription'],
  network: ['مشكلة شبكة', 'network problem'],
  registerFailed: ['مقدرناش نسجّل الجهاز', 'the device could not be registered']
};

export function pushReasonText(reason, ar) {
  const hit = PUSH_REASONS[String(reason || '')];
  if (hit) return ar ? hit[0] : hit[1];
  const http = /^http(\d{3})$/.exec(String(reason || ''));
  if (http) return ar ? `السيرفر رد ${http[1]}` : `the server answered ${http[1]}`;
  return ar ? `حصل خطأ (${reason})` : `something went wrong (${reason})`;
}

// The panel rebuilds after the run, so the outcome is kept here: a message that vanishes the moment
// it is written reads as if nothing happened.
let lastMigrateState = '';

export function settingsSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const report = migrationReport(ar ? 'ar' : 'en');
  const last = report.last;
  const when = last ? new Date(last.at) : null;
  const pad = (n) => String(n).padStart(2, '0');
  const html = `
    <div class="group">
      <h3>${L('نسخة البيانات المحفوظة', 'Saved data version')}</h3>
      <p class="small-note">${L(`نسخة البيانات على الجهاز: ${report.version} · أحدث نسخة يفهمها البرنامج: ${report.target}. الترقية بتحصل لوحدها عند الفتح وبتقولك، ومابتمسحش حاجة.`, `Data version on this device: ${report.version} · newest this build understands: ${report.target}. It upgrades itself on open, tells you, and deletes nothing.`)}</p>
      <p class="small-note">${last && when
        ? L(`آخر ترحيل: من ${last.from} لـ${last.to} — ${pad(when.getHours())}:${pad(when.getMinutes())}.`, `Last migration: ${last.from} to ${last.to} — ${pad(when.getHours())}:${pad(when.getMinutes())}.`)
        : L('مفيش ترحيل حصل على الجهاز ده لسه.', 'No migration has run on this device yet.')}</p>
      <ul class="small-note" style="margin:6px 0;padding-inline-start:16px">
        ${report.steps.map((st) => `<li>${L('لنسخة', 'to version')} ${st.to}: ${st.text}</li>`).join('')}
      </ul>
      <div class="row wrap">
        <button class="btn" id="st-migrate">${L('شغّل الترحيل دلوقتي', 'Run the migration now')}</button>
      </div>
      <div class="small-note" id="st-migrate-state" role="status" aria-live="polite">${lastMigrateState}</div>
    </div>
    <div class="group">
      <h3>${L('سيرفرات تبديل الوش', 'Face swap servers')}</h3>
      <p class="small-note">${L('البرنامج بيجرّب الأساسي الأول وبيقع على الاحتياطي. لو غيّرت اللينك، البرنامج بيسأل السيرفر الجديد عن نقطته ووسائطه بنفسه (بدون كود). الأساسي الحالي معطّل عندهم — التفاصيل في «لسه».', 'The app tries the primary first and falls back to the backup. Change a link and the app asks the new server for its own endpoint and arguments by itself (no code). The current primary is broken on their side — see the not-yet list.')}</p>
      <label class="small-note">${L('الأساسي', 'Primary')}</label>
      <input class="input" id="st-fs-primary" type="url" placeholder="${FACE_SPACES.primary.url}">
      <label class="small-note">${L('الاحتياطي', 'Backup')}</label>
      <input class="input" id="st-fs-backup" type="url" placeholder="${FACE_SPACES.backup.url}">
      <div class="row wrap" style="margin-top:6px">
        <button class="btn primary" id="st-fs-save">${L('احفظ', 'Save')}</button>
        <button class="btn" id="st-fs-reset">${L('رجّع الافتراضي', 'Reset to default')}</button>
      </div>
      <p class="small-note" id="st-fs-note"></p>
    </div>
    <div class="group">
      <h3>${L('نسخة إعدادات', 'Settings file')}</h3>
      <p class="small-note">${L('البرنامج محلي بالكامل ومفيش حساب، فالمزامنة بين الأجهزة معناها ملف بتنقله بنفسك: اختصاراتك، إضافاتك، وإعدادات مزوّد AI — بدون المفتاح (المفتاح بيفضل على الجهاز اللي اتكتب فيه).', 'The editor is local and has no account, so moving to another device means carrying a file: your shortcuts, plugins and AI provider settings — without the key, which stays on the device it was typed on.')}</p>
      <div class="row wrap" style="margin-top:6px">
        <button class="btn primary" id="st-export">${L('نزّل ملف الإعدادات', 'Download the settings file')}</button>
        <button class="btn" id="st-import">${L('استورد ملف إعدادات', 'Import a settings file')}</button>
        <input type="file" id="st-file" accept="application/json,.json" hidden>
      </div>
      <p class="small-note" id="st-note"></p>
      <div class="row wrap" style="margin-top:8px;gap:6px">
        <button class="btn" id="st-link">${L('لينك إعدادات (للموبايل)', 'Settings link (for the phone)')}</button>
      </div>
      <div class="row wrap" id="st-link-row" style="margin-top:6px;gap:6px" hidden>
        <input id="st-link-url" class="text" readonly dir="ltr" style="flex:1;min-width:180px;font-size:11px" />
        <button class="btn" id="st-link-copy">${L('انسخ', 'Copy')}</button>
      </div>
      <p class="small-note" id="st-link-note" hidden></p>
    </div>
    <div class="group">
      <h3>${L('سجل الأوامر', 'Command history')}</h3>
      <p class="small-note">${L('آخر ٦٠ أمر شغّلتهم، بنفس الترتيب اللي بيفتح بيه لوحة الأوامر. الملف بينقل السجل لجهاز تاني ويدمجه مع اللي عنده بدل ما يمسحه.', 'The last 60 commands you ran, in the same order the command palette opens with. The file carries the log to another device and merges it with what is already there instead of replacing it.')}</p>
      <div class="row wrap" style="margin-top:6px">
        <button class="btn" id="st-log-export">${L('نزّل سجل الأوامر', 'Download the command log')}</button>
        <button class="btn" id="st-log-import">${L('استورد سجل أوامر', 'Import a command log')}</button>
        <button class="btn" id="st-log-clear">${L('امسح السجل', 'Clear the log')}</button>
        <input type="file" id="st-log-file" accept="application/json,.json" hidden>
      </div>
      <p class="small-note" id="st-log-note">${L(`${readLog().length} أمر في السجل`, `${readLog().length} commands in the log`)}</p>
    </div>
    <div class="group">
      <h3>${L('إشعارات حقيقية (Web Push)', 'Real push notifications')}</h3>
      <p class="small-note">${L('إشعار بيوصل والتطبيق مقفول: الاشتراك بيتسجل على سيرفر (Supabase) والدالة اللي في السيرفر هي اللي بتبعت — المفتاح الخاص بيقعد هناك، مش في المتصفح.', 'A notification that arrives with the app closed: the subscription is registered on a server (Supabase) and a server function sends it — the private key stays there, never in the browser.')}</p>
      <div class="row wrap" style="margin-top:6px">
        <button class="btn primary" id="st-push-on">${L('فعّل الإشعارات الحقيقية', 'Turn real push on')}</button>
        <button class="btn" id="st-push-off">${L('إيقاف', 'Turn off')}</button>
        <button class="btn" id="st-push-test">${L('جرّب إشعار', 'Send a test')}</button>
      </div>
      <p class="small-note"><span class="chip" id="st-push-state" data-state="notEnabled">—</span></p>
      <p class="small-note" id="st-push-note"></p>
    </div>
    <div class="group">
      <h3>${L('إشعارات المتصفح', 'Browser notifications')}</h3>
      <p class="small-note">${L('إشعار حقيقي لما شغل طويل يخلص والتطبيق في الخلفية (تصدير، صورة AI). الإشعار بيطلع من الصفحة نفسها — «Push» والتطبيق مقفول محتاج سيرفر، وده مكتوب في الحدود.', 'A real notification when a long job finishes while the tab is in the background (export, AI image). The page raises it itself — push while the app is closed needs a server, which is written down in the limits.')}</p>
      <div class="row wrap" style="margin-top:6px">
        <button class="btn" id="st-notify-on">${L('فعّل الإشعارات', 'Turn notifications on')}</button>
        <button class="btn" id="st-notify-off">${L('اقفلها', 'Turn them off')}</button>
      </div>
      <p class="small-note" id="st-notify-note"></p>
    </div>
    <div class="group">
      <h3>${L('مزوّد النصوص (AI)', 'Text provider (AI)')}</h3>
      <p class="small-note">${L('المفتاح مش هنا ومابيتعرضش في الواجهة: كل طلب بيروح لدالة سيرفر على Supabase وهي اللي بتحمل السر. لو مفيش مفتاح، الاختبار بيقول «مستني المفتاح» مش نجاح.', 'The key is not here and is never shown in the UI: every call goes to a Supabase Edge Function that holds the secret. With no key, the test says “waiting for the key”, not success.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:6px">
        <label class="small-note">${L('الافتراضي', 'Default')}</label>
        <select id="st-ai-default" class="input"></select>
        <label class="small-note">${L('الموديل', 'Model')}</label>
        <select id="st-ai-model" class="input"></select>
        <label class="small-note">${L('الاحتياطي', 'Backup')}</label>
        <select id="st-ai-backup" class="input"></select>
      </div>
      <div id="st-ai-status" class="small-note" style="margin-top:6px"></div>
      <div class="row wrap" style="gap:6px;margin-top:6px">
        <button class="btn" id="st-ai-test">${L('اختبر الاتصال', 'Test connection')}</button>
        <button class="btn" id="st-ai-clear">${L('فضّي اللوج', 'Clear log')}</button>
      </div>
      <p class="small-note" id="st-ai-note"></p>
      <div id="st-ai-caps" class="small-note"></div>
      <div id="st-ai-log" class="small-note" style="direction:ltr;text-align:left"></div>
    </div>`;

  const bind = (root) => {
    // The migration runs by itself on open; this button is for "show me it happening now".
    root.querySelector('#st-migrate')?.addEventListener('click', () => {
      const state = root.querySelector('#st-migrate-state');
      const out = migrateData();
      lastMigrateState = out.ok
        ? out.changed
          ? L(`اترقّت من ${out.from} لـ${out.to} — مفيش حاجة اتمسحت.`, `Moved from ${out.from} to ${out.to} — nothing was deleted.`)
          : L(`البيانات عند النسخة ${out.to} خلاص — مفيش حاجة محتاجة ترحيل.`, `The data is already at version ${out.to} — nothing needed migrating.`)
        : L('الترحيل مش قادر يشتغل على المتصفح ده (مفيش تخزين محلي).', 'The migration cannot run in this browser (no local storage).');
      if (state) state.textContent = lastMigrateState;
      root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
    });
    // Face swap servers: two links, saved on the device; a new link is discovered by the engine.
    const fsPrimary = root.querySelector('#st-fs-primary');
    const fsBackup = root.querySelector('#st-fs-backup');
    const fsNote = root.querySelector('#st-fs-note');
    if (fsPrimary && fsBackup) {
      const prefs = readSpacePrefs();
      fsPrimary.value = prefs.primary;
      fsBackup.value = prefs.backup;
      fsNote.textContent = prefs.primary === FACE_SPACES.primary.url && prefs.backup === FACE_SPACES.backup.url
        ? L('الافتراضي مستخدم دلوقتي', 'using the defaults')
        : L('السيرفرات متغيّرة من هنا', 'custom servers are in use');
      root.querySelector('#st-fs-save').addEventListener('click', () => {
        const saved = saveSpacePrefs({ primary: fsPrimary.value, backup: fsBackup.value });
        fsPrimary.value = saved.primary;
        fsBackup.value = saved.backup;
        fsNote.textContent = L('اتحفظ — الطلب الجاي هيستخدم السيرفرات دي', 'saved — the next swap uses these servers');
      });
      root.querySelector('#st-fs-reset').addEventListener('click', () => {
        const back = resetSpacePrefs();
        fsPrimary.value = back.primary;
        fsBackup.value = back.backup;
        fsNote.textContent = L('رجعت للافتراضي', 'back to the defaults');
      });
    }

    const note = root.querySelector('#st-note');
    const file = root.querySelector('#st-file');
    const logNote = root.querySelector('#st-log-note');
    const logFile = root.querySelector('#st-log-file');
    const pushNote = root.querySelector('#st-push-note');
    const stateBadge = root.querySelector('#st-push-state');
    const paintPush = async (extra = '') => {
      if (!pushNote) return;
      const st = await pushStatus();
      const bits = [];
      bits.push(st.subscribed ? L('الجهاز ده مشترك', 'this device is subscribed') : L('الجهاز ده مش مشترك', 'this device is not subscribed'));
      // The browser's own permission is the thing the user has to fix first, so say it plainly.
      if (typeof Notification !== 'undefined' && Notification.permission) {
        bits.push(L(`الإذن: ${Notification.permission === 'granted' ? 'مسموح' : Notification.permission === 'denied' ? 'مرفوض من المتصفح' : 'لسه مطلوب'}`, `permission: ${Notification.permission}`));
      }
      if (!st.configured) bits.push(L('السيرفر مش متظبط', 'server not configured'));
      const text = bits.join(' · ');
      pushNote.textContent = extra ? `${extra} · ${text}` : text;
      if (stateBadge) {
        stateBadge.textContent = ar ? st.ar : st.en;
        stateBadge.className = `chip ${st.state === 'subscribed' ? 'on' : ''}`;
        stateBadge.dataset.state = st.state;
      }
    };
    // A stale subscription is renewed quietly on open; the note says what happened.
    ensureFreshSubscription().then((r) => paintPush(r.renewed ? L('اتجدّد الاشتراك', 'subscription renewed') : '')).catch(() => paintPush());
    root.querySelector('#st-push-on')?.addEventListener('click', async () => {
      pushNote && (pushNote.textContent = L('بيطلب الإذن…', 'asking for permission…'));
      const r = await enablePush();
      paintPush(r.ok ? L('اتفعّل ✓', 'turned on ✓') : L(`مش هينفع: ${pushReasonText(r.reason, true)}`, `could not: ${pushReasonText(r.reason, false)}`));
    });
    root.querySelector('#st-push-off')?.addEventListener('click', async () => {
      await disablePush();
      paintPush(L('اتقفل', 'turned off'));
    });
    root.querySelector('#st-push-test')?.addEventListener('click', async () => {
      const r = await enqueueNotification({ title: L('اختبار من Pixexls', 'Test from Pixexls'), body: L('لو وصلتك دي والتطبيق مقفول، يبقى Push شغال.', 'If this reached you with the app closed, push works.'), tag: 'pixexls-test' });
      paintPush(r.ok ? L('الإشعار في طابور السيرفر — بيوصل خلال دقيقة', 'queued on the server — arrives within a minute') : L(`الطابور رفض: ${pushReasonText(r.reason, true)}`, `the queue refused: ${pushReasonText(r.reason, false)}`));
    });
    // ---- text providers ----
    const aiDefault = root.querySelector('#st-ai-default');
    const aiModel = root.querySelector('#st-ai-model');
    const aiBackup = root.querySelector('#st-ai-backup');
    const aiNote = root.querySelector('#st-ai-note');
    const aiStatus = root.querySelector('#st-ai-status');
    const aiCaps = root.querySelector('#st-ai-caps');
    const aiLog = root.querySelector('#st-ai-log');
    const CAP_WORDS = {
      write: L('كتابة', 'write'), rewrite: L('إعادة صياغة', 'rewrite'), proofread: L('تدقيق', 'proofread'),
      summarize: L('تلخيص', 'summarise'), titles: L('عناوين', 'titles'), describe: L('وصف التصميم', 'describe'),
      adCopy: L('نص إعلاني', 'ad copy'), analyse: L('تحليل نص', 'analyse text'), typography: L('تايبوجرافي', 'typography'),
      arabic: L('عربي', 'Arabic')
    };
    const paintAi = () => {
      const prefs = readPrefs();
      const opts = (sel, value, list, label) => {
        sel.innerHTML = list.map((x) => `<option value="${x.id}" ${x.id === value ? 'selected' : ''}>${label(x)}</option>`).join('');
      };
      const roleWord = (r) => (r === 'default' ? ` (${L('أساسي', 'default')})` : r === 'backup' ? ` (${L('احتياطي', 'backup')})` : '');
      if (aiDefault) opts(aiDefault, prefs.defaultProvider, PROVIDERS, (x) => `${x.name}${roleWord(x.role)}`);
      if (aiBackup) opts(aiBackup, prefs.backupProvider, PROVIDERS.filter((p) => p.id !== prefs.defaultProvider), (p) => p.name);
      const p = providerById(prefs.defaultProvider);
      if (aiModel && p) aiModel.innerHTML = p.models.map((m) => `<option value="${m}" ${m === modelFor(p.id, prefs) ? 'selected' : ''}>${m}</option>`).join('');
      if (aiStatus) {
        aiStatus.innerHTML = PROVIDERS.map((x) => {
          const role = x.id === prefs.defaultProvider ? L('أساسي', 'default') : x.id === prefs.backupProvider ? L('احتياطي', 'backup') : L('متاح', 'available');
          return `<span class="chip" data-provider="${x.id}">${x.name} · ${role} · ${modelFor(x.id, prefs)}</span>`;
        }).join(' ');
      }
      if (aiCaps && p) aiCaps.textContent = `${L('قدرات', 'Capabilities')}: ${p.capabilities.map((c) => CAP_WORDS[c] || c).join(' · ')}`;
      if (aiLog) {
        const log = readAiLog().slice(-8).reverse();
        aiLog.textContent = log.length ? log.map((e) => `${new Date(e.at).toLocaleTimeString()} · ${e.provider || ''} · ${e.kind || ''}${e.task ? '/' + e.task : ''} · ${e.ok ? 'ok' : (e.state || e.error || 'fail')} · ${e.ms || 0}ms`).join('\n') : L('اللوج فاضي.', 'The log is empty.');
      }
    };
    paintAi();
    aiDefault?.addEventListener('change', () => {
      const prefs = readPrefs();
      const next = aiDefault.value;
      writePrefs({ defaultProvider: next, backupProvider: prefs.backupProvider === next ? (next === 'groq' ? 'gemini' : 'groq') : prefs.backupProvider });
      paintAi();
    });
    aiModel?.addEventListener('change', () => {
      const prefs = readPrefs();
      writePrefs({ models: { ...(prefs.models || {}), [prefs.defaultProvider]: aiModel.value } });
      paintAi();
    });
    aiBackup?.addEventListener('change', () => { writePrefs({ backupProvider: aiBackup.value }); paintAi(); });
    root.querySelector('#st-ai-test')?.addEventListener('click', async () => {
      const prefs = readPrefs();
      if (aiNote) aiNote.textContent = L('بيختبر…', 'testing…');
      const out = await testConnection(prefs.defaultProvider);
      const label = out.state === 'waitingKey' ? L('مستني المفتاح — الدالة شغالة ومفيش مفتاح محفوظ لسه', 'Waiting for the key — the function runs but no key is stored yet')
        : out.state === 'ready' ? L(`شغال ✓ (${out.model || ''} · ${out.ms}ms)`, `working ✓ (${out.model || ''} · ${out.ms}ms)`)
        : out.state === 'notConfigured' ? L('السيرفر مش متظبط', 'the server is not configured')
        : L(`فشل: ${out.reason || out.state}`, `failed: ${out.reason || out.state}`);
      if (aiNote) aiNote.textContent = label;
      paintAi();
    });
    root.querySelector('#st-ai-clear')?.addEventListener('click', () => { clearAiLog(); paintAi(); });

    const notifyNote = root.querySelector('#st-notify-note');
    const paintNotify = (extra = '') => {
      if (!notifyNote) return;
      const p = notifyPermission();
      const state = p === 'unsupported' ? L('المتصفح ده مش بيدعم الإشعارات', 'This browser has no notification support')
        : p === 'granted' ? (notifyEnabled() ? L('مفعّلة', 'on') : L('مسموحة بس مقفولة', 'allowed but off'))
        : p === 'denied' ? L('مرفوضة من إعدادات المتصفح — لازم تسمحها من هناك', 'Blocked in the browser settings — allow it there')
        : L('لسه مسموحش', 'not asked yet');
      notifyNote.textContent = extra ? `${extra} · ${state}` : state;
    };
    paintNotify();
    root.querySelector('#st-notify-on')?.addEventListener('click', async () => {
      const r = await requestPermission();
      paintNotify(r.ok ? L('اتفعّلت', 'turned on') : L(`مش هينفع: ${r.reason}`, `could not: ${r.reason}`));
    });
    root.querySelector('#st-notify-off')?.addEventListener('click', () => {
      setNotifyEnabled(false);
      paintNotify(L('اتقفلت', 'turned off'));
    });
    const logCount = () => {
      if (logNote) logNote.textContent = L(`${readLog().length} أمر في السجل`, `${readLog().length} commands in the log`);
    };
    root.querySelector('#st-log-export')?.addEventListener('click', () => {
      const data = exportLog();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = logFileName();
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (logNote) logNote.textContent = L(`اتنزّل: ${data.entries.length} أمر.`, `Downloaded: ${data.entries.length} commands.`);
    });
    root.querySelector('#st-log-import')?.addEventListener('click', () => logFile?.click());
    root.querySelector('#st-log-clear')?.addEventListener('click', () => {
      clearLog();
      logCount();
      if (logNote) logNote.textContent = L('السجل فضي.', 'The log is empty.');
    });
    logFile?.addEventListener('change', () => {
      const f = logFile.files && logFile.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const r = importLog(String(reader.result || ''));
        if (!r.ok) {
          if (logNote) logNote.textContent = L(`الملف مرفوض: ${r.reason}`, `File refused: ${r.reason}`);
          return;
        }
        if (logNote) logNote.textContent = L(`اتضاف ${r.added} أمر — السجل بقى ${r.total}.`, `Added ${r.added} commands — the log now has ${r.total}.`);
      };
      reader.readAsText(f);
    });
    root.querySelector('#st-link')?.addEventListener('click', async () => {
      const row = root.querySelector('#st-link-row');
      const noteEl = root.querySelector('#st-link-note');
      const input = root.querySelector('#st-link-url');
      const res = await buildSettingsLink(location.href);
      row.hidden = false;
      noteEl.hidden = false;
      input.value = res.url;
      input.select();
      noteEl.textContent = res.tooLong
        ? L(`اللينك طويل (${res.length} حرف، الحد ١٢٠٠٠) — بعض التطبيقات هتقصّه. استخدم الملف بدل اللينك.`,
            `Link too long (${res.length} chars, limit 12000) — some apps will cut it. Use the file instead.`)
        : L(`اللينك ${res.length} حرف. افتحه على الجهاز التاني وهيسألك قبل ما يطبّق.`,
            `Link is ${res.length} chars. Open it on the other device and it asks before applying.`);
    });
    root.querySelector('#st-link-copy')?.addEventListener('click', async () => {
      const input = root.querySelector('#st-link-url');
      const noteEl = root.querySelector('#st-link-note');
      try {
        await navigator.clipboard.writeText(input.value);
        noteEl.textContent = L('اتنسخ — افتحه على الجهاز التاني.', 'Copied — open it on the other device.');
      } catch {
        input.select();
        noteEl.textContent = L('النسخ ممنوع من المتصفح — اللينك محدد، اضغط Ctrl+C.', 'Clipboard blocked — the link is selected, press Ctrl+C.');
      }
    });
    root.querySelector('#st-export')?.addEventListener('click', () => {
      const data = exportSettings();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = settingsFileName();
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (note) note.textContent = L(`اتنزّل: ${data.plugins.length} إضافة · ${Object.keys(data.bindings).length} اختصار.`, `Downloaded: ${data.plugins.length} plugins · ${Object.keys(data.bindings).length} shortcuts.`);
    });
    root.querySelector('#st-import')?.addEventListener('click', () => file?.click());
    file?.addEventListener('change', () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const r = importSettings(String(reader.result || ''));
        if (!r.ok) {
          if (note) note.textContent = L(`الملف مرفوض: ${r.reason}`, `File refused: ${r.reason}`);
          return;
        }
        if (note) note.textContent = L(`اتطبّق: ${r.summary.bindings} اختصار · ${r.summary.plugins} إضافة · ${r.summary.palette || 0} لون · ${r.summary.textStyles || 0} ستايل نص · ${r.summary.effectPresets || 0} ستايل تأثير${r.summary.ai ? ' · إعدادات AI' : ''}`, `Applied: ${r.summary.bindings} shortcuts · ${r.summary.plugins} plugins${r.summary.ai ? ' · AI settings' : ''}`);
        handlers.refresh?.();
      };
      reader.readAsText(f);
    });
  };

  return { title: L('نقل الإعدادات', 'Move your settings'), html, bind };
}
