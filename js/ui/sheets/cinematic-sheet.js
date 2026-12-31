// The cinematic studio, part 1: the reference manager. Every picture that comes in is given a role, and
// the panel shows which roles are still empty — so the rest of the studio can ask for what is missing
// instead of inventing it. Nothing here calls a model: this part only collects and labels.
import { getLang } from '../../core/i18n.js';
import {
  ROLES, list, addReference, setRole, removeReference, moveReference, clearReferences,
  budget, byRole, missingRoles, onReferencesChange
} from '../../engines/cinematic-references.js';
import { FORMATS, GENRES, recommend } from '../../engines/cinematic-knowledge.js';
import { tasteWeights, tasteSummary } from '../../engines/design-references.js';
import { generateDirections, gapsFor } from '../../engines/cinematic-directions.js';
import { buildPrompt, scoreDirection, PROVIDERS } from '../../engines/cinematic-prompt.js';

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
      <h3>${L('الأنسب لذوقك', 'Closest to your taste')}</h3>
      <p class="small-note">${L('محسوبة من مراجعك المحفوظة', 'Counted from the references you saved')}: ${tasteSummary(ar)}</p>
      <ul class="list-plain">
        ${recommend(tasteWeights(), 5).map((r) => `<li><div class="row" style="gap:8px"><span style="flex:1">${ar ? r.ar : r.en} <span class="small-note">(${r.kind === 'format' ? L('صيغة', 'format') : L('جانر', 'genre')})</span></span><span class="small-note">${Math.round(r.fit * 100)}%</span></div></li>`).join('')}
      </ul>
    </div>
    <div class="group">
      <h3>${L('الصيغ', 'Formats')} (${FORMATS.length})</h3>
      <div class="row wrap" style="gap:6px">${FORMATS.map((f) => `<span class="chip" style="cursor:default">${ar ? f.ar : f.en}</span>`).join(' ')}</div>
      <div style="margin-top:10px">
        <select class="sel" id="cn-format" aria-label="${L('تفاصيل صيغة', 'Format details')}">
          <option value="">${L('اختار صيغة تشوف لغتها البصرية', 'Pick a format to see its visual language')}</option>
          ${FORMATS.map((f) => `<option value="${f.id}">${ar ? f.ar : f.en}</option>`).join('')}
        </select>
      </div>
      <div class="small-note" id="cn-format-info" style="margin-top:8px"></div>
    </div>
    <div class="group">
      <h3>${L('الجانرات', 'Genres')} (${GENRES.length})</h3>
      <div class="row wrap" style="gap:6px">${GENRES.map((g) => `<span class="chip" style="cursor:default">${ar ? g.ar : g.en}</span>`).join(' ')}</div>
      <div style="margin-top:10px">
        <select class="sel" id="cn-genre" aria-label="${L('تفاصيل جانر', 'Genre details')}">
          <option value="">${L('اختار جانر تشوف لغته البصرية', 'Pick a genre to see its visual language')}</option>
          ${GENRES.map((g) => `<option value="${g.id}">${ar ? g.ar : g.en}</option>`).join('')}
        </select>
      </div>
      <div class="small-note" id="cn-genre-info" style="margin-top:8px"></div>
    </div>
    <div class="group">
      <h3>${L('مولّد الاتجاهات', 'Direction generator')}</h3>
      <p class="small-note">${L('بيولّد اتجاهات مختلفة في التكوين فعلًا — مش نفس الكادر بلون تاني. كل اتجاه بيقول على أنهي مرجع استند.', 'It produces directions that differ in composition, not the same frame in another colour. Each one says which reference it leaned on.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="cn-gen">${L('ولّد اتجاهات', 'Generate directions')}</button>
        <span class="small-note">${L('بيستخدم الصيغة والجانر اللي فوق', 'Uses the format and genre chosen above')}</span>
      </div>
      <div id="cn-directions" style="margin-top:10px"></div>
      <p class="small-note" id="cn-gen-note" role="status" aria-live="polite"></p>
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
    // The knowledge library: a format's language on demand, in the same panel the references live in.
    root.querySelector('#cn-format')?.addEventListener('change', (e) => {
      const box = root.querySelector('#cn-format-info');
      const f = FORMATS.find((x) => x.id === e.target.value);
      if (!box) return;
      if (!f) { box.textContent = ''; return; }
      box.innerHTML = `<b>${f.purpose}</b><br>${L('التكوين', 'Structure')}: ${f.structure.join(' · ')}<br>${L('المعايير', 'Criteria')}: ${f.criteria.join(' · ')}<br>${L('البالِت', 'Palette')}: ${f.palette}<br>${L('الإضاءة', 'Lighting')}: ${f.lighting}<br>${L('التايبوغرافي', 'Type')}: ${f.type}`;
    });
    root.querySelector('#cn-genre')?.addEventListener('change', (e) => {
      const box = root.querySelector('#cn-genre-info');
      const g = GENRES.find((x) => x.id === e.target.value);
      if (!box) return;
      if (!g) { box.textContent = ''; return; }
      box.innerHTML = `<b>${g.language}</b><br>${L('البالِت', 'Palette')}: ${g.palette}<br>${L('الإضاءة', 'Lighting')}: ${g.lighting}<br>${L('التايبوغرافي', 'Type')}: ${g.type}`;
    });
    // Directions: the format and genre picked above, the roles the references actually fill, and a seed
    // that changes when the person presses again — same press, same directions.
    let genSeed = 1;
    root.querySelector('#cn-gen')?.addEventListener('click', async () => {
      const box = root.querySelector('#cn-directions');
      const note = root.querySelector('#cn-gen-note');
      const formatId = root.querySelector('#cn-format')?.value || 'film-poster';
      const genreId = root.querySelector('#cn-genre')?.value || 'drama';
      const grouped = byRole();
      const res = generateDirections({ formatId, genreId, roles: grouped, seed: genSeed, count: 5 });
      genSeed += 1;
      if (!res.ok) { if (note) note.textContent = L('اختار صيغة وجانر الأول', 'Pick a format and a genre first'); return; }
      if (box) {
        box.innerHTML = res.directions.map((d, i) => `
          <div style="border:1px solid var(--panel-3);border-radius:10px;padding:10px;margin-bottom:8px">
            <div class="row" style="gap:8px"><b style="flex:1">${i + 1}. ${d.title}</b><span class="small-note">${d.strategy}</span></div>
            <div class="small-note" style="margin-top:6px">${L('الفكرة', 'Idea')}: ${d.idea}</div>
            <div class="small-note">${L('الميتافور', 'Metaphor')}: ${d.metaphor}</div>
            <div class="small-note">${L('التكوين', 'Composition')}: ${d.composition}</div>
            <div class="small-note">${L('نقطة التركيز', 'Focal point')}: ${d.focalPoint} · ${L('الشخصية', 'Character')}: ${d.characterPlacement}</div>
            <div class="small-note">${L('الخلفية', 'Background')}: ${d.background}</div>
            <div class="small-note">${L('البالِت', 'Palette')}: ${d.palette}</div>
            <div class="small-note">${L('الإضاءة', 'Lighting')}: ${d.lighting}</div>
            <div class="small-note">${L('التايبوغرافي', 'Type')}: ${d.typography}</div>
            <div class="small-note">${L('الأثر', 'Feel')}: ${d.emotion}</div>
            <div class="small-note">${L('مستند على', 'Leans on')}: ${d.leansOn.length ? d.leansOn.join(' · ') : L('مفيش مرجع لسه — الاتجاه من قواعد الجانر', 'no reference yet — from the genre rules')}</div>
            <div class="row wrap" style="gap:6px;margin-top:8px">
              <button class="chip" data-prompt="${i}">${L('ابنِ البرومبت', 'Build the prompt')}</button>
              <button class="chip" data-score="${i}">${L('قيّم الاتجاه', 'Score it')}</button>
              <button class="chip" data-transfer="${i}">${L('انقل للمحرر', 'Send to the editor')}</button>
            </div>
            <div class="small-note" data-out="${i}" style="margin-top:6px"></div>
          </div>`).join('');
      }
      root.__directions = res.directions;
      root.__format = formatId;
      root.__genre = genreId;
      const gaps = gapsFor(res.directions);
      if (note) note.textContent = `${res.count} ${L('اتجاه · كلهم مختلفين في التكوين', 'directions · all different in composition')}${gaps.length ? ` · ${L('ينفع تزوّد مراجع لـ', 'more references would sharpen')}: ${gaps.join(' · ')}` : ''}`;
    });
    // Part 4 actions: a prompt, a score, or a real move into the editor — each says what it did.
    root.querySelector('#cn-directions')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-prompt],[data-score],[data-transfer]');
      if (!btn) return;
      const idx = Number(btn.dataset.prompt ?? btn.dataset.score ?? btn.dataset.transfer);
      const d = (root.__directions || [])[idx];
      const out = root.querySelector(`[data-out="${idx}"]`);
      if (!d || !out) return;

      if (btn.dataset.prompt !== undefined) {
        const pr = buildPrompt(d, { provider: 'pollinations', formatId: root.__format, genreId: root.__genre });
        out.innerHTML = pr.ok
          ? `<b>${L('البرومبت', 'Prompt')}</b> (${pr.chars}/${pr.maxChars})<br>${pr.prompt}<br>${pr.negativesSupported ? `<b>${L('سلبي', 'Negative')}</b>: ${pr.negative}<br>` : `<i>${L('المزوّد ده مش بيدعم قيود سلبية', 'This provider does not take negative constraints')}</i><br>`}${pr.note}`
          : L('مقدرتش أبني برومبت', 'Could not build a prompt');
        return;
      }
      if (btn.dataset.score !== undefined) {
        const sc = scoreDirection(d, { genreId: root.__genre, weights: tasteWeights() });
        out.innerHTML = `<b>${L('التقييم', 'Score')}: ${sc.overall}/100</b><br>${sc.criteria.map((c) => `${c.ar} ${c.score}`).join(' · ')}<br><i>${sc.disclaimer}</i>`;
        return;
      }
      // Transfer: a real text layer with the direction's name, on the document, as one undo step.
      try {
        const layer = store.addLayer('text', { text: d.title, size: 96, color: '#ffffff', commit: false });
        if (layer) {
          layer.x = Math.round(store.doc.width * 0.08);
          layer.y = Math.round(store.doc.height * 0.72);
          layer.w = Math.round(store.doc.width * 0.84);
          store.commit('cinematic-transfer');
          out.textContent = L(`اتنقل: طبقة نص «${d.title}» على المستند — تراجع واحد بيشيلها`, `Sent: a text layer “${d.title}” on the document — one undo removes it`);
        } else out.textContent = L('مقدرتش أنقل — افتح مستند الأول', 'Could not send — open a document first');
      } catch (err) {
        out.textContent = L('مقدرتش أنقل', 'Could not send');
      }
    });
    root.querySelector('#cn-clear')?.addEventListener('click', () => {
      clearReferences();
      say(L('القائمة اتفضّت', 'The list is empty'));
      refresh();
    });
  }

  return { title: L('الاستوديو السينمائي', 'Cinematic studio'), html, bind };
}
