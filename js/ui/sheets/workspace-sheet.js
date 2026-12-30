// Workspace profiles panel (req. 155): the built-in arrangements plus the user's own, applied with one
// press. Applying writes the same layout the editor already restores between reloads, then repaints
// both docks so what the user sees changes immediately.
import { getLang } from '../../core/i18n.js';
import { allProfiles, saveProfile, updateProfile, deleteProfile, setActive, activeId, matches, label, loadProfiles } from '../../engines/workspace-profiles.js';
import { saveLayout } from '../layout-state.js';

export function workspaceSheet(store, deps = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  // The shell owns the docks; it is reached through the same handle the app exposes, so the panel can
  // repaint them the moment a profile is applied.
  const shell = deps.shell || (typeof window !== 'undefined' ? window.__pixexls?.shell : null);

  const html = `
    <div class="group">
      <h3>${L('مساحات العمل', 'Workspace profiles')}</h3>
      <p class="small-note">${L('ترتيب اللوحات لكل نوع شغل: السوشيال بيحتاج الطبقات والخصائص، تحرير الصور بيحتاج الألوان، الفيديو بيحتاج الخط الزمني. اختار واحد أو احفظ ترتيبك.', 'A panel arrangement per kind of work: social needs layers and properties, photo editing needs colour, video needs the timeline. Pick one, or save your own.')}</p>
      <div class="small-note" id="wp-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group"><h3>${L('جاهزة', 'Built in')}</h3><div id="wp-builtin"></div></div>
    <div class="group"><h3>${L('بتاعتك', 'Yours')}</h3><div id="wp-mine"></div>
      <div class="row wrap" style="gap:6px;margin-top:10px">
        <input type="text" class="grow" id="wp-name" placeholder="${L('اسم مساحة جديدة…', 'Name a new workspace…')}">
        <button class="btn primary" id="wp-save">${L('احفظ الوضع الحالي', 'Save the current layout')}</button>
      </div>
      <div class="small-note" id="wp-msg" role="status" aria-live="polite"></div>
    </div>`;

  const bind = (root) => {
    const state = root.querySelector('#wp-state');
    const builtin = root.querySelector('#wp-builtin');
    const mine = root.querySelector('#wp-mine');
    const msg = root.querySelector('#wp-msg');
    const nameInput = root.querySelector('#wp-name');

    const current = () => ({ side: shell?.docked?.side || 'layers', bottom: shell?.docked?.bottom || 'properties' });

    const rowHtml = (p, { removable = false } = {}) => `
      <div class="row wrap" data-wp-row="${esc(p.id)}" style="gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line)">
        <b style="flex:1;min-width:0">${esc(label(p, ar))}</b>
        <span class="small-note" dir="ltr">${esc(p.layout.side)} · ${esc(p.layout.bottom)}</span>
        <span class="badge ${matches(p, current()) ? 'ok' : ''}" data-wp-here="${esc(p.id)}">${matches(p, current()) ? L('إنت هنا', 'you are here') : ''}</span>
        <button class="chip" data-wp-apply="${esc(p.id)}">${L('طبّق', 'Apply')}</button>
        ${removable ? `<button class="chip" data-wp-update="${esc(p.id)}">${L('حدّثه من الحالي', 'Update from current')}</button>
        <button class="chip" data-wp-delete="${esc(p.id)}">${L('احذف', 'Delete')}</button>` : ''}
      </div>`;

    const paint = () => {
      const cur = current();
      if (state) state.textContent = L(`الوضع الحالي: ${cur.side} · ${cur.bottom}`, `Current layout: ${cur.side} · ${cur.bottom}`);
      if (builtin) builtin.innerHTML = allProfiles().filter((p) => p.builtin).map((p) => rowHtml(p)).join('');
      const list = loadProfiles();
      if (mine) mine.innerHTML = list.length ? list.map((p) => rowHtml(p, { removable: true })).join('') : `<p class="small-note">${L('مفيش مساحات من عندك لسه.', 'No workspaces of your own yet.')}</p>`;
      root.querySelectorAll('[data-wp-apply]').forEach((b) => b.addEventListener('click', () => {
        const p = allProfiles().find((x) => x.id === b.dataset.wpApply);
        if (!p) return;
        if (shell) { shell.docked = { ...p.layout }; }
        saveLayout(p.layout);
        setActive(p.id);
        shell?.renderSide?.();
        shell?.renderBottom?.();
        shell?.syncSideTabs?.();
        shell?.syncBottomTabs?.();
        paint();
        if (msg) msg.textContent = L(`اتطبقت «${label(p, ar)}».`, `Applied “${label(p, ar)}”.`);
      }));
      root.querySelectorAll('[data-wp-update]').forEach((b) => b.addEventListener('click', () => {
        const res = updateProfile(b.dataset.wpUpdate, current());
        paint();
        if (msg) msg.textContent = res.ok ? L('اتحدّثت من الوضع الحالي.', 'Updated from the current layout.') : L('مقدرتش أحدّثها.', 'Could not update it.');
      }));
      root.querySelectorAll('[data-wp-delete]').forEach((b) => b.addEventListener('click', () => {
        const res = deleteProfile(b.dataset.wpDelete);
        paint();
        if (msg) msg.textContent = res.ok ? L('اتحذفت.', 'Deleted.') : L('مقدرتش أحذفها.', 'Could not delete it.');
      }));
    };

    root.querySelector('#wp-save')?.addEventListener('click', () => {
      const res = saveProfile(nameInput?.value, current());
      if (msg) {
        msg.textContent = res.ok ? L(`اتحفظت «${res.profile.name}».`, `Saved “${res.profile.name}”.`)
          : res.reason === 'duplicate' ? L('فيه مساحة بالاسم ده — غيّر الاسم أو حدّث اللي موجودة.', 'A workspace already has that name — rename it or update the existing one.')
          : res.reason === 'noName' ? L('اكتب اسم الأول.', 'Give it a name first.')
          : L('مقدرتش أحفظ (التخزين ممتلئ أو المتصفح مانع).', 'Could not save (storage full or blocked).');
      }
      if (res.ok && nameInput) nameInput.value = '';
      paint();
    });

    paint();
  };

  return { title: L('مساحات العمل', 'Workspace profiles'), html, bind };
}
