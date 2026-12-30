// Project safety panel (reqs 276, 281, 284, 285): the file spec, an integrity check that really hashes
// the payload, format detection from the bytes, and the single-tab write lock.
import { getLang } from '../../core/i18n.js';
import { SPEC, buildProject, validateProject, detectFormat, acquireLock, releaseLock, lockStatus } from '../../engines/project-safety.js';

export function projectSafetySheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  let tabId = null;

  const html = `
    <div class="group">
      <h3>${L('مواصفة ملف المشروع', 'Project file specification')}</h3>
      <p class="small-note">${L(`الصيغة نسخة ${SPEC.version} — الملف JSON فيه ${SPEC.fields.length} حقول معروفة، وأي حقل ناقص بيتقال مش بيعدّي بصمت.`, `Format version ${SPEC.version} — the file is JSON with ${SPEC.fields.length} known fields, and a missing one is reported instead of passing silently.`)}</p>
      <ul class="list-plain" id="ps-spec"></ul>
    </div>
    <div class="group">
      <h3>${L('فحص سلامة المشروع', 'Project integrity check')}</h3>
      <p class="small-note">${L('بيتبني ملف المشروع من المستند الحالي، وتتحسب بصمته (FNV-1a) وتتقارن، وتتفحص الأصول اللي الطبقات بتشاور عليها.', 'The project file is built from the current document, its checksum (FNV-1a) is computed and compared, and the assets the layers point at are checked.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="ps-check">${L('افحص المشروع الحالي', 'Check the current project')}</button>
        <label class="btn" for="ps-file" style="cursor:pointer">${L('اختبر ملف (بالبايتات)', 'Test a file (by its bytes)')}</label>
        <input id="ps-file" type="file" hidden>
      </div>
      <ul class="list-plain" id="ps-result" style="margin-top:8px"></ul>
      <div class="small-note" id="ps-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${L('قفل الكتابة', 'Write lock')}</h3>
      <p class="small-note">${L('تاب واحد بس بيكتب في المشروع المحلي في نفس الوقت. القفل حقيقي (Web Locks) وبيرجع لـlease لو المتصفح مش داعمه.', 'One tab writes the local project at a time. The lock is real (Web Locks), with a lease fallback when the browser has none.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn" id="ps-lock">${L('خد القفل للتاب ده', 'Take the lock for this tab')}</button>
        <button class="btn" id="ps-unlock">${L('سيب القفل', 'Release the lock')}</button>
      </div>
      <div class="small-note" id="ps-lock-state"></div>
    </div>`;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function renderLock(root) {
    const el = root.querySelector('#ps-lock-state');
    if (!el) return;
    const st = lockStatus();
    if (!st.held) {
      el.textContent = L('مفيش قفل حاليًا — التاب ده يقدر يكتب.', 'No lock held — this tab can write.');
      return;
    }
    // A Web Lock has no expiry time, so it must not show one: the lease does, and says when.
    el.textContent = st.via === 'web-locks'
      ? L(`القفل محتجز للتاب ${st.id || 'ده'} (Web Locks — بيتساب بالزرار، ومش بيقفل لوحده).`, `Lock held for tab ${st.id || 'this one'} (Web Locks — released by the button, it does not expire on its own).`)
      : L(`القفل محتجز (${st.id || 'تاب'}) لحد ${new Date(st.until || Date.now()).toLocaleTimeString()} — lease بينتهي لوحده.`, `Lock held (${st.id || 'tab'}) until ${new Date(st.until || Date.now()).toLocaleTimeString()} — a lease that expires on its own.`);
  }

  function bind(root) {
    const spec = root.querySelector('#ps-spec');
    if (spec) {
      spec.innerHTML = SPEC.fields.map(([name, type, why]) => `<li><span dir="ltr">${esc(name)} <span class="small-note">(${esc(type)})</span></span><span class="small-note">${esc(why)}</span></li>`).join('');
    }
    renderLock(root);

    root.querySelector('#ps-check')?.addEventListener('click', () => {
      const project = buildProject(store.doc);
      const text = JSON.stringify(project);
      const result = validateProject(text);
      const rows = root.querySelector('#ps-result');
      if (rows) {
        const items = [
          [L('البصمة', 'Checksum'), `${esc(project.integrity.checksum)} — ${result.checksum === 'match' ? L('مطابقة', 'matches') : L(result.checksum === 'mismatch' ? 'مش مطابقة' : 'مفيش', result.checksum)}`],
          [L('الطبقات', 'Layers'), String(result.layers)],
          [L('الأصول المذكورة', 'Assets listed'), String(project.integrity.assets.length)],
          [L('أخطاء', 'Errors'), String(result.errors.length)],
          [L('تحذيرات', 'Warnings'), String(result.warnings.length)]
        ];
        rows.innerHTML = items.map(([a, b]) => `<li><span>${esc(a)}</span><span class="small-note">${b}</span></li>`).join('') +
          result.errors.map((e) => `<li><span style="color:var(--danger)">${esc(e)}</span></li>`).join('') +
          result.warnings.map((w) => `<li><span class="small-note">${esc(w)}</span></li>`).join('');
      }
      const state = root.querySelector('#ps-state');
      if (state) state.textContent = result.ok ? L('المشروع سليم — بصمة مطابقة ومفيش أخطاء.', 'The project is sound — checksum matches and there are no errors.') : L(`${result.errors.length} خطأ لازم يتصلح.`, `${result.errors.length} errors to fix.`);
    });

    const input = root.querySelector('#ps-file');
    input?.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const buf = await file.arrayBuffer();
      const detected = detectFormat(new Uint8Array(buf));
      const rows = root.querySelector('#ps-result');
      const state = root.querySelector('#ps-state');
      if (rows) {
        rows.innerHTML = `<li><span>${L('الصيغة المكتشفة', 'Detected format')}</span><span class="small-note">${esc(ar ? detected.nameAr : detected.nameEn)} <span dir="ltr">(${detected.kind})</span></span></li>`;
        if (detected.kind === 'project' || detected.kind === 'json') {
          const check = validateProject(detected.parsed);
          rows.innerHTML += `<li><span>${L('فحص المحتوى', 'Content check')}</span><span class="small-note">${check.ok ? L('سليم', 'sound') : L(`${check.errors.length} خطأ`, `${check.errors.length} errors`)}</span></li>`;
        }
      }
      if (state) state.textContent = L(`الملف "${file.name}" — ${file.size} بايت، صيغته ${ar ? detected.nameAr : detected.nameEn}.`, `File "${file.name}" — ${file.size} bytes, detected as ${ar ? detected.nameAr : detected.nameEn}.`);
    });

    root.querySelector('#ps-lock')?.addEventListener('click', async () => {
      const res = await acquireLock();
      tabId = res.id || null;
      const state = root.querySelector('#ps-lock-state');
      if (state) state.textContent = res.ok
        ? L(`خدت القفل (${res.via}) للتاب ${res.id}.`, `Lock taken (${res.via}) for tab ${res.id}.`)
        : L('القفل محتجز في تاب تاني.', 'The lock is held by another tab.');
      renderLock(root);
    });
    root.querySelector('#ps-unlock')?.addEventListener('click', () => {
      const res = releaseLock(tabId);
      const state = root.querySelector('#ps-lock-state');
      if (state) state.textContent = res.ok && res.released ? L('اتساب القفل.', 'The lock was released.') : L('مفيش قفل باسم التاب ده.', 'No lock held by this tab.');
      renderLock(root);
    });
  }

  return { title: L('سلامة المشروع', 'Project safety'), html, bind };
}
