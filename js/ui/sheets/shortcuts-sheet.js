// Keyboard shortcuts — the list and the editor. Every row shows the binding the
// app actually listens for, and «عدّل» lets the user press a new combination;
// overrides are saved locally (core/shortcuts.js) and reset per row or all at once.
import { t, getLang } from '../../core/i18n.js';
import { ACTIONS, loadBindings, saveBinding, resetBinding, resetAllBindings, specFromEvent, specLabel, isCustom, isReserved, findConflict } from '../../core/shortcuts.js';
import { lastKey, onKey as onLoggedKey } from '../../core/key-log.js';

// The try-it result survives a re-render: pressing F2 opens the rename field, which refreshes the open
// panel, so a message written into the old DOM would vanish the moment it became true.
let TRY = null;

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
      <h3>${L('الاختصار وصل فعلًا؟', 'Did the shortcut actually arrive?')}</h3>
      <p class="small-note">${L('ده وقت آخر مرة البرنامج نفسه شاف فيها F2 — مش إعادة للكود. اقفل اللوحة، دوس F2، وارجع افتحها: الوقت هيتغيّر.', 'This is the last time the app itself saw F2 — not a replay of the code. Close the panel, press F2, and come back: the time changes.')}</p>
      <p class="small-note" id="kb-f2-state" role="status" aria-live="polite">${(() => {
        const last = lastKey('renameLayer');
        return `${L('آخر مرة وصلت:', 'Last seen:')} ${last ? new Date(last).toLocaleTimeString(ar ? 'ar-EG' : 'en-GB') : L('ولا مرة', 'never')}`;
      })()}</p>
      <p class="small-note" id="kb-note"></p>
      <button class="dock-btn" id="kb-reset-all">${L('رجّع كل الاختصارات للافتراضي', 'Reset every shortcut to default')}</button>
    </div>`;

  const bind = (root) => {
    const host = root || document;
    let capturing = null;
    // The try button arms a wait; the panel reports the press with how long it took. Nothing here
    // fakes a key: only a real keydown that the app's own shortcut matcher accepted writes a log row.
    const f2State = host.querySelector('#kb-f2-state');
    const when = (ms) => new Date(ms).toLocaleTimeString(ar ? 'ar-EG' : 'en-GB');
    // The panel updates itself if it is still on screen when F2 arrives; if it was closed, the line
    // reads the log again on the next render.
    onLoggedKey((row) => {
      if (!row || row.action !== 'renameLayer' || !f2State || !f2State.isConnected) return;
      f2State.textContent = `${L('آخر مرة وصلت:', 'Last seen:')} ${when(row.at)}`;
    });
    const stopCapture = () => {
      if (capturing) {
        const el = host.querySelector(`[data-kbd="${capturing}"]`);
        if (el) el.classList.remove('capturing');
      }
      capturing = null;
    };
    const repaint = (id) => {
      if (!id) return;
      const el = host.querySelector(`[data-kbd="${id}"]`);
      if (!el) return;
      el.classList.remove('capturing');
      el.textContent = specLabel(loadBindings()[id]);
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
      try {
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
      } finally {
        // The listener is on window with capture: if this is skipped, the next key the user
        // presses anywhere is eaten and recorded as a shortcut.
        stopCapture();
      }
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
      const note = host.querySelector('#kb-note');
      if (note) note.textContent = L('رجع للافتراضي', 'Reset to default');
    }));
    const all = host.querySelector('#kb-reset-all');
    if (all) all.addEventListener('click', () => {
      resetAllBindings();
      ACTIONS.forEach((a) => repaint(a.id));
    });
  };

  return { title: t('shortcuts'), html, bind };
}
