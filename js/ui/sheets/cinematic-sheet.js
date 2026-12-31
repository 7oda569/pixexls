// The cinematic studio, part 1: the reference manager. Every picture that comes in is given a role, and
// the panel shows which roles are still empty — so the rest of the studio can ask for what is missing
// instead of inventing it. Nothing here calls a model: this part only collects and labels.
import { getLang } from '../../core/i18n.js';
import {
  ROLES, list, addReference, setRole, removeReference, moveReference, clearReferences,
  budget, byRole, missingRoles, onReferencesChange
} from '../../engines/cinematic-references.js';

export function cinematicSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const mb = (n) => (n / (1024 * 1024)).toFixed(2);
  const items = list();
  const b = budget();
  const missing = missingRoles();
  const grouped = byRole();

  const roleOptions = (current) => ROLES.map((r) => `<option value="${r.id}"${current === r.id ? ' selected' : ''}>${ar ? r.ar : r.en}</option>`).join('');

  const rows = items.map((it, i) => `
    <li style="display:block;margin-bottom:10px">
      <div class="row" style="gap:8px;align-items:center">
        <img src="" data-thumb="${it.id}" alt="" style="width:54px;height:54px;object-fit:cover;border-radius:8px;background:var(--panel-3)">
        <div style="flex:1;min-width:0">
          <div style="font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${it.name || L('مرجع', 'Reference')} ${i + 1}</div>
          <div class="small-note">${mb(it.bytes)} MB${it.width ? ` · ${it.width}×${it.height}` : ''}</div>
        </div>
        <select class="sel" data-role-for="${it.id}" aria-label="${L('دور المرجع', 'Reference role')}">${roleOptions(it.role)}</select>
      </div>
      <div class="row" style="gap:6px;margin-top:6px">
        <button class="chip" data-up="${it.id}" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button class="chip" data-down="${it.id}" ${i === items.length - 1 ? 'disabled' : ''}>↓</button>
        <button class="chip" data-remove="${it.id}">${L('احذف', 'Remove')}</button>
      </div>
    </li>`).join('');

  const roleChips = ROLES.map((r) => {
    const n = grouped[r.id].length;
    return `<span class="chip ${n ? 'on' : ''}" style="cursor:default">${ar ? r.ar : r.en} ${n ? `· ${n}` : ''}</span>`;
  }).join(' ');

  const html = `
    <div class="group">
      <h3>${L('الاستوديو السينمائي — المراجع', 'Cinematic studio — references')}</h3>
      <p class="small-note">${L('ارفع الصور اللي بتلهمك، وحدّد لكل واحدة **دورها**: دي الإضاءة، دي الزي، دي التكوين. البرنامج مش بيفترض إن المرجع يتنسخ — كل دور بيتقرا لوحده.', 'Bring the pictures that inspire you and give each one its **role**: this is the lighting, this is the costume, this is the composition. Nothing is copied by default — each role is read on its own.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="cn-add">${L('أضف صور مرجع', 'Add reference images')}</button>
        <button class="chip" id="cn-clear" ${items.length ? '' : 'disabled'}>${L('فضّي القائمة', 'Clear the list')}</button>
      </div>
      <input type="file" id="cn-file" accept="image/*" multiple hidden>
      <p class="small-note" id="cn-state" role="status" aria-live="polite">${L('المساحة المستخدمة', 'Space used')}: ${mb(b.used)} / ${mb(b.limit)} MB</p>
    </div>
    <div class="group">
      <h3>${L('المراجع', 'References')} ${items.length ? `(${items.length})` : ''}</h3>
      ${items.length ? `<ul class="list-plain" id="cn-list">${rows}</ul>` : `<p class="small-note">${L('مفيش مراجع لسه. ابدأ بصورة واحدة وحدّد دورها.', 'No references yet. Start with one picture and give it a role.')}</p>`}
      <div class="row wrap" style="gap:6px;margin-top:8px">${roleChips}</div>
    </div>
    <div class="group">
      <h3>${L('الناقص', 'Still missing')}</h3>
      <p class="small-note">${missing.length
        ? `${L('الأدوار اللي مفيش لها مرجع', 'Roles with no reference')}: ${missing.map((m) => (ar ? m.ar : m.en)).join(' · ')}`
        : L('كل دور له مرجع واحد على الأقل.', 'Every role has at least one reference.')}</p>
      <p class="small-note">${L('الجزء الجاي: مكتبة الصيغ والجانرات، وبعدها مولّد الاتجاهات — بيقرا من الأدوار دي.', 'Next parts: the format and genre library, then the direction generator — both read from these roles.')}</p>
    </div>`;

  function bind(root) {
    const state = root.querySelector('#cn-state');
    const say = (text) => { if (state) state.textContent = text; };
    const refresh = () => root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));

    // Thumbnails: the store keeps data URLs, and the panel draws them once it is in the DOM.
    for (const it of list()) {
      const img = root.querySelector(`[data-thumb="${it.id}"]`);
      if (!img) continue;
      const src = (window.__pixexls?.cinematic?.srcOf?.(it.id)) || null;
      if (src) img.src = src;
    }

    root.querySelector('#cn-add')?.addEventListener('click', () => root.querySelector('#cn-file')?.click());
    root.querySelector('#cn-file')?.addEventListener('change', async (e) => {
      const files = [...(e.target.files || [])];
      if (!files.length) return;
      say(L('بيقرا الصور…', 'Reading the images…'));
      let added = 0; let refused = 0; let refusedReason = '';
      for (const file of files) {
        const dataUrl = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result || ''));
          r.onerror = rej;
          r.readAsDataURL(file);
        });
        const dims = await new Promise((res) => {
          const img = new Image();
          img.onload = () => res({ w: img.naturalWidth, h: img.naturalHeight });
          img.onerror = () => res({ w: null, h: null });
          img.src = dataUrl;
        });
        // The first role is a starting guess the person can change in one tap — never a silent copy.
        const res = addReference({ src: dataUrl, name: file.name, role: ROLES[0].id, width: dims.w, height: dims.h });
        if (res.ok) added += 1;
        else { refused += 1; refusedReason = res.reason; }
      }
      e.target.value = '';
      say(refused
        ? `${L('اتضاف', 'Added')} ${added} · ${L('اترفض', 'refused')} ${refused} (${refusedReason === 'budget' ? L('المساحة خلصت', 'out of space') : refusedReason})`
        : `${L('اتضاف', 'Added')} ${added} — ${L('حدّد دور كل صورة تحت', 'set each picture’s role below')}`);
      refresh();
    });

    root.querySelectorAll('[data-role-for]').forEach((sel) => sel.addEventListener('change', () => {
      const res = setRole(sel.dataset.roleFor, sel.value);
      if (res.ok) { say(L('الدور اتحدد', 'Role set')); refresh(); }
      else say(L('مقدرتش أحفظ الدور', 'Could not save the role'));
    }));
    root.querySelectorAll('[data-remove]').forEach((btn) => btn.addEventListener('click', () => {
      removeReference(btn.dataset.remove); refresh();
    }));
    root.querySelectorAll('[data-up]').forEach((btn) => btn.addEventListener('click', () => {
      moveReference(btn.dataset.up, -1); refresh();
    }));
    root.querySelectorAll('[data-down]').forEach((btn) => btn.addEventListener('click', () => {
      moveReference(btn.dataset.down, 1); refresh();
    }));
    root.querySelector('#cn-clear')?.addEventListener('click', () => {
      clearReferences();
      say(L('القائمة اتفضّت', 'The list is empty'));
      refresh();
    });
  }

  return { title: L('الاستوديو السينمائي', 'Cinematic studio'), html, bind };
}
