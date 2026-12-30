// Keyboard shortcuts — the list and the editor. Every row shows the binding the
// app actually listens for, and «عدّل» lets the user press a new combination;
// overrides are saved locally (core/shortcuts.js) and reset per row or all at once.
import { t, getLang } from '../../core/i18n.js';
import { ACTIONS, loadBindings, saveBinding, resetBinding, resetAllBindings, specFromEvent, specLabel, isCustom, isReserved, findConflict } from '../../core/shortcuts.js';

export function shortcutsSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const groups = [
    { title: L('الملف', 'File'), ids: ['save', 'palette'] },
    { title: L('التراجع والتعديل', 'Undo and editing'), ids: ['undo', 'redo', 'copy', 'cut', 'paste'] },
    { title: L('التحديد والطبقات', 'Selection and layers'), ids: ['invert', 'selectionToLayer', 'fill', 'duplicateLayer', 'renameLayer', 'deleteLayer', 'deleteLayerBack'] },
    { title: L('الفرشاة', 'Brush'), ids: ['brushSmaller', 'brushBigger'] },
    { title: L('تحريك الطبقة', 'Nudging the layer'), ids: ['nudgeLeft', 'nudgeRight', 'nudgeUp', 'nudgeDown'] }
  ];
  const nameOf = (a) => (ar ? a.ar : a.en);
  const rowHtml = (a, bindings) => `
    <li data-row="${a.id}">
      <span>${nameOf(a)}</span>
      <span class="kb-cell">
        <span class="kbd" data-kbd="${a.id}">${specLabel(bindings[a.id])}</span>
        ${a.fixed ? `<span class="kb-fixed">${L('ثابت', 'Fixed')}</span>` : `<button class="kb-btn" data-edit="${a.id}">${L('عدّل', 'Change')}</button>`}
        <button class="kb-btn kb-reset" data-reset="${a.id}" ${isCustom(a.id) ? '' : 'hidden'}>${L('افتراضي', 'Default')}</button>
      </span>
    </li>`;
  const bindings = loadBindings();
  const html = `
    <div class="group">
      <p class="small-note">${t('shortcutsHint')} ${L('اضغط «عدّل» وبعدها اضغط الاختصار الجديد — Esc بيلغي. لو الاختصار مستخدم في أمر تاني، هيتشال من الأمر التاني.', 'Press "Change", then press the new combination — Esc cancels. If the combo is already taken, it is removed from the other action.')}</p>
    </div>
    ${groups.map((g) => `
      <div class="group">
        <h3>${g.title}</h3>
        <ul class="list-plain">
          ${g.ids.map((id) => ACTIONS.find((a) => a.id === id)).filter(Boolean).map((a) => rowHtml(a, bindings)).join('')}
        </ul>
      </div>`).join('')}
    <div class="group">
      <p class="small-note" id="kb-note"></p>
      <button class="dock-btn" id="kb-reset-all">${L('رجّع كل الاختصارات للافتراضي', 'Reset every shortcut to default')}</button>
    </div>`;

  const bind = (root) => {
    const host = root || document;
    let capturing = null;
    const repaint = (id) => {
      const b = loadBindings();
      const kbd = host.querySelector(`[data-kbd="${id}"]`);
      if (kbd) kbd.textContent = specLabel(b[id]);
      const reset = host.querySelector(`[data-reset="${id}"]`);
      if (reset) reset.hidden = !isCustom(id);
    };
    const stopCapture = () => {
      if (capturing) {
        const el = host.querySelector(`[data-kbd="${capturing}"]`);
        if (el) el.classList.remove('capturing');
      }
      capturing = null;
    };
    const onKey = (e) => {
      if (!capturing) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') { stopCapture(); return; }
      const spec = specFromEvent(e);
      if (!spec) return;
      if (isReserved(spec)) {
        const kbd = host.querySelector(`[data-kbd="${capturing}"]`);
        if (kbd) kbd.textContent = L('متصفح محجوز — جرّب تاني', 'Browser reserved — try again');
        return;
      }
      const before = loadBindings();
      const previous = before[capturing];
      const conflict = findConflict(capturing, spec, before);
      saveBinding(capturing, spec);
      if (conflict) {
        // Swap instead of leaving two actions on one key (a reset would collide
        // again when the other action's default is the same combo).
        saveBinding(conflict, previous);
        repaint(conflict);
        const other = ACTIONS.find((a) => a.id === conflict);
        const note = host.querySelector('#kb-note');
        if (other && note) note.textContent = L(`الاختصارين اتبدّلوا بين «${nameOf(ACTIONS.find((a) => a.id === capturing))}» و«${other.ar}».`, `The two shortcuts were swapped between "${nameOf(ACTIONS.find((a) => a.id === capturing))}" and "${other.en}".`);
      }
      repaint(capturing);
      stopCapture();
    };
    if (window.__kbCaptureCleanup) window.__kbCaptureCleanup();
    window.addEventListener('keydown', onKey, true);
    window.__kbCaptureCleanup = () => window.removeEventListener('keydown', onKey, true);
    host.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => {
      const id = btn.dataset.edit;
      if (capturing === id) { stopCapture(); return; }
      stopCapture();
      capturing = id;
      const kbd = host.querySelector(`[data-kbd="${id}"]`);
      if (kbd) { kbd.classList.add('capturing'); kbd.textContent = L('اضغط الاختصار…', 'Press keys…'); }
    }));
    host.querySelectorAll('[data-reset]').forEach((btn) => btn.addEventListener('click', () => {
      resetBinding(btn.dataset.reset);
      repaint(btn.dataset.reset);
    }));
    const all = host.querySelector('#kb-reset-all');
    if (all) all.addEventListener('click', () => {
      resetAllBindings();
      ACTIONS.forEach((a) => repaint(a.id));
    });
  };

  return { title: t('shortcuts'), html, bind };
}
