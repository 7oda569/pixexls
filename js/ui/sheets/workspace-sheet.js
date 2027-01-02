// «تخطيط اللوحات» — the editor's own panels, arranged and named: social, photo, video, colour inspect,
// plus whatever the person saves. A profile touches nothing in the document; it only says which panel
// sits on the side and which sits at the bottom, and it goes through the same path a press goes through.
import { getLang } from '../../core/i18n.js';
import { allProfiles, saveProfile, updateProfile, deleteProfile, setActive, activeId, matches } from '../../engines/workspace-profiles.js';

export function workspaceSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const shell = () => (handlers.shell || window.__pixexls?.shell || null);
  const current = () => {
    const s = shell();
    return s && s.docked ? { side: s.docked.side, bottom: s.docked.bottom } : { side: 'layers', bottom: 'properties' };
  };
  // A profile's name may be a plain string (saved here) or {ar,en} (the built-ins). Both read the same.
  const nameOf = (p) => (typeof p.name === 'string' ? p.name : (p.name && (ar ? p.name.ar : p.name.en)) || p.id);
  const sideText = { layers: L('الطبقات', 'Layers'), channels: L('القنوات', 'Channels'), paths: L('المسارات', 'Paths') };
  const bottomText = { properties: L('الخصائص', 'Properties'), color: L('اللون', 'Colour'), timeline: L('التايم لاين', 'Timeline') };

  const html = `
    <div class="group">
      <h3>${L('تخطيط اللوحات', 'Workspace layout')}</h3>
      <p class="small-note">${L('التخطيط بيحدد اللوحة اللي على الجنب واللوحة اللي تحت — مش بيلمس التصميم نفسه. اختار تخطيط وبيتطبّق فورًا ويفضل معاك بعد ما تقفل.', 'A layout decides which panel sits on the side and which at the bottom — it never touches the design. Pick one and it applies at once and stays after a reload.')}</p>
      <div class="row wrap" style="gap:8px;margin-top:8px">
        <button class="btn primary" id="ws-save" type="button">${L('احفظ التخطيط الحالي', 'Save the current layout')}</button>
        <span class="small-note" id="ws-state" role="status" aria-live="polite"></span>
      </div>
      <div class="small-note" id="ws-now" style="margin-top:6px"></div>
    </div>
    <div class="group">
      <div id="ws-list"></div>
    </div>`;

  function bind(root) {
    const list = root.querySelector('#ws-list');
    const state = root.querySelector('#ws-state');
    const now = root.querySelector('#ws-now');
    const saveBtn = root.querySelector('#ws-save');

    const paint = () => {
      const cur = current();
      now.textContent = `${L('دلوقتي', 'Now')}: ${sideText[cur.side] || cur.side} · ${bottomText[cur.bottom] || cur.bottom}`;
      const active = activeId();
      list.innerHTML = allProfiles().map((p) => {
        const on = matches(p, cur) || p.id === active;
        return `<div class="row" style="gap:6px;margin:0 0 6px;align-items:center;flex-wrap:nowrap;padding:4px 8px;border-radius:10px;border:1px solid ${on ? 'rgba(99,196,122,.6)' : 'rgba(255,255,255,.12)'}" data-ws-row="${p.id}">
          <span style="font-weight:600;font-size:13px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${nameOf(p)}</span>
          <span class="small-note" style="white-space:nowrap;font-size:11px">${sideText[p.layout.side] || p.layout.side} · ${bottomText[p.layout.bottom] || p.layout.bottom}</span>
          <button class="btn" data-ws-act="apply" type="button" style="padding:2px 10px;font-size:12px">${L('طبّق', 'Apply')}</button>
          ${p.builtin ? '' : `<button class="btn" data-ws-act="update" type="button">${L('حدّثه', 'Update')}</button>
          <button class="btn" data-ws-act="delete" type="button">${L('امسحه', 'Delete')}</button>`}
        </div>`;
      }).join('');
    };

    const apply = (id) => {
      const p = allProfiles().find((x) => x.id === id);
      if (!p) return;
      const s = shell();
      if (!s || typeof s.applyWorkspace !== 'function') { state.textContent = L('الواجهة مش جاهزة — جرّب تاني.', 'The interface is not ready — try again.'); return; }
      const r = s.applyWorkspace(p.layout);
      setActive(p.id);
      state.textContent = r.changed ? L('اتطبّق.', 'Applied.') : L('التخطيط ده هو اللي شغال دلوقتي.', 'That is the layout already running.');
      paint();
    };

    list.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ws-act]');
      if (!b) return;
      const id = b.closest('[data-ws-row]')?.dataset.wsRow;
      if (!id) return;
      if (b.dataset.wsAct === 'apply') { apply(id); return; }
      if (b.dataset.wsAct === 'update') { updateProfile(id, current()); setActive(id); state.textContent = L('اتحدّث على التخطيط الحالي.', 'Updated to the current layout.'); paint(); return; }
      if (b.dataset.wsAct === 'delete') { deleteProfile(id); state.textContent = L('اتمسح.', 'Deleted.'); paint(); }
    });

    saveBtn.addEventListener('click', () => {
      const name = window.prompt(L('اسم التخطيط؟', 'Name the layout?'), L('تخطيطي', 'My layout'));
      if (!name) return;
      const p = saveProfile(name.trim().slice(0, 40), current());
      setActive(p.id);
      state.textContent = L(`اتحفظ «${nameOf(p)}».`, `Saved “${nameOf(p)}”.`);
      paint();
    });

    paint();
  }

  return { title: L('تخطيط اللوحات', 'Workspace layout'), html, bind };
}
