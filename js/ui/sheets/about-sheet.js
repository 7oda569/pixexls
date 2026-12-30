// About / honest status panel: what Phase 1 actually does, what is still missing, and the state of the
// files on this device — including whether any of them came from an older build (req. 142/271).
import { t, getLang } from '../../core/i18n.js';
import { VERSION, PHASE1_FEATURES, NOT_YET } from '../../core/status.js';
import { storage } from '../../engines/storage-engine.js';
import { DOC_VERSION } from '../../engines/document-engine.js';

export function aboutSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const rows = PHASE1_FEATURES.map((f) => `
    <li><span>${f.name}</span><span class="badge ${f.state === 'verified' ? 'ok' : 'wip'}">${t(f.state)}</span></li>`).join('');
  const notYet = NOT_YET.map((n) => `<li><span>${n}</span><span class="badge">${t('notStarted')}</span></li>`).join('');
  const html = `
    <div class="group">
      <h3>Pixexls · ${VERSION} <span class="small-note" id="about-deployed"></span></h3>
      <p class="small-note">${t('phase1')} — ${t('notYet')}.</p>
    </div>
    <div class="group">
      <h3>${L('ملفاتك على الجهاز', 'Your files on this device')}</h3>
      <p class="small-note" id="about-deployed-note"></p>
      <p class="small-note" id="compat-line">${L('بنجهّز الأرقام…', 'Reading the numbers…')}</p>
      <div class="row">
        <button class="btn primary" id="compat-migrate" hidden>${L('رقّي المشاريع القديمة', 'Upgrade the older projects')}</button>
      </div>
      <p class="small-note" id="compat-note"></p>
    </div>
    <div class="group">
      <h3>${t('features')}</h3>
      <ul class="list-plain">${rows}</ul>
    </div>
    <div class="group">
      <h3>${t('notYet')}</h3>
      <ul class="list-plain">${notYet}</ul>
    </div>`;

  const bind = (root) => {
    // One number, and it is the version of the code this page is actually running. Fetching a
    // static file for it (sw.js or status.js) can return a stale CDN copy and show a number that
    // contradicts the app the person is looking at.
    const deployed = root.querySelector('#about-deployed-note');
    if (deployed) {
      deployed.textContent = L('ده رقم الكود اللي شغال في الصفحة دي دلوقتي', 'This is the version of the code running on this page right now');
    }
    const line = root.querySelector('#compat-line');
    const note = root.querySelector('#compat-note');
    const btn = root.querySelector('#compat-migrate');
    const read = async () => {
      let list = [];
      try { list = await storage.list(); } catch { list = []; }
      const old = list.filter((p) => (Number(p.version) || 0) < DOC_VERSION);
      line.textContent = L(
        `صيغة الملفات: الإصدار ${DOC_VERSION} · عندك ${list.length} مشروع محفوظ، منهم ${old.length} من إصدار أقدم.`,
        `File format: version ${DOC_VERSION} · ${list.length} saved projects, ${old.length} of them from an older version.`
      );
      if (btn) btn.hidden = old.length === 0;
      if (!list.length) note.textContent = L('مفيش مشاريع محفوظة على الجهاز لسه.', 'No projects saved on this device yet.');
      else if (!old.length) note.textContent = L('كل الملفات بأحدث صيغة — مش محتاجة أي ترقية.', 'Everything is already the current format — nothing to upgrade.');
      else note.textContent = L('الترقية بتفتح كل ملف قديم وتحدّثه للصيغة الحالية من غير ما تلمس الرسم.', 'Upgrading opens each older file and updates it to the current format without touching the artwork.');
    };
    read();
    btn?.addEventListener('click', async () => {
      btn.disabled = true;
      note.textContent = L('بنرقّي…', 'Upgrading…');
      let res = { checked: 0, migrated: 0, failed: 0 };
      try { res = await storage.migrateAll(); } catch { /* reported below */ }
      note.textContent = L(
        `اتفحص ${res.checked} مشروع · اترقّى ${res.migrated} · فشل ${res.failed} — كله بقى على الإصدار ${DOC_VERSION}.`,
        `${res.checked} checked · ${res.migrated} upgraded · ${res.failed} failed — all at version ${DOC_VERSION}.`
      );
      btn.disabled = false;
      await read();
    });
  };

  return { title: t('about'), html, bind };
}
