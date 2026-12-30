// Reference collections panel (req. 248): keep the references that matter, grouped per project, with
// the measurements taken once at add time. Each item can be compared with the design as it is now.
import { getLang } from '../../core/i18n.js';
import { checkFile, reasonText } from '../../engines/file-guard.js';
import { analyseReference, compareWithReference, measureCurrent } from '../../engines/reference-analysis.js';
import { listCollections, createCollection, deleteCollection, addItem, removeItem, thumbFromImage, totals } from '../../engines/reference-collections.js';

export function referenceCollectionsSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  const html = `
    <div class="group">
      <h3>${L('مجموعات المراجع', 'Reference collections')}</h3>
      <p class="small-note">${L('المراجع بتتخزن جوه المشروع نفسه (مش في المتصفح بس)، ومعاها القياسات اللي اتاخدت وقت الإضافة. تقدر تقارن أي مرجع بالتصميم الحالي.', 'References live in the project itself (not just in this browser), with the measurements taken when they were added. Any reference can be compared with the design as it is now.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <input type="text" class="grow" id="rc-name" placeholder="${L('اسم مجموعة جديدة…', 'Name a new collection…')}">
        <button class="btn primary" id="rc-create">${L('أنشئ مجموعة', 'Create collection')}</button>
      </div>
      <div class="small-note" id="rc-state" role="status" aria-live="polite"></div>
    </div>
    <div id="rc-list"></div>`;

  const bind = (root) => {
    const state = root.querySelector('#rc-state');
    const list = root.querySelector('#rc-list');
    const nameInput = root.querySelector('#rc-name');
    let message = '';
    // A rejected file has to stay visible on the collection it was picked for. Before this the panel only
    // said it in the top line, which is off-screen once you are down in a collection, so a bad file looked
    // accepted. Keyed by collection id so a repaint keeps saying it.
    const blocked = {};

    const say = (text) => { message = text; paint(); };

    const paint = () => {
      const cols = listCollections(store.doc);
      const t = totals(store.doc);
      if (state) {
        state.textContent = message || L(`${t.collections} مجموعة · ${t.items} مرجع`, `${t.collections} collections · ${t.items} references`);
      }
      if (!list) return;
      list.innerHTML = cols.length ? cols.map((c) => `
        <div class="group" data-rc-col="${esc(c.id)}">
          <div class="row wrap" style="gap:8px;align-items:center">
            <h3 style="margin:0;flex:1">${esc(c.name)}</h3>
            <span class="badge">${c.items.length} ${L('مرجع', 'references')}</span>
            <label class="chip${blocked[c.id] ? ' is-bad' : ''}" for="rc-file-${esc(c.id)}" style="cursor:pointer" data-rc-pick="${esc(c.id)}">${blocked[c.id] ? L('ملف مرفوض — اختار غيره', 'File rejected — pick another') : L('أضف مرجع', 'Add a reference')}</label>
            <input type="file" id="rc-file-${esc(c.id)}" accept="image/*" hidden>
            <button class="chip" data-rc-del="${esc(c.id)}">${L('احذف المجموعة', 'Delete collection')}</button>
          </div>
          <div class="small-note note-bad" data-rc-err="${esc(c.id)}" role="status" aria-live="polite" ${blocked[c.id] ? '' : 'hidden'} style="margin-top:6px">${blocked[c.id] ? esc(blocked[c.id]) : ''}</div>
          <div class="row wrap" style="gap:10px;margin-top:10px">
            ${c.items.length ? c.items.map((it) => `
              <figure data-rc-item="${esc(it.id)}" style="margin:0;width:150px">
                <img src="${esc(it.thumb)}" alt="${esc(it.name)}" style="width:150px;height:110px;object-fit:cover;border-radius:10px;border:1px solid var(--line)">
                <figcaption class="small-note" style="margin-top:4px">${esc(it.name)}</figcaption>
                <div class="row" style="gap:4px;margin-top:4px">
                  <button class="chip" data-rc-compare="${esc(c.id)}|${esc(it.id)}">${L('قارن', 'Compare')}</button>
                  <button class="chip" data-rc-remove="${esc(c.id)}|${esc(it.id)}">${L('احذف', 'Delete')}</button>
                </div>
              </figure>`).join('') : `<p class="small-note">${L('مفيش مراجع في المجموعة دي لسه.', 'No references in this collection yet.')}</p>`}
          </div>
          <div class="small-note" data-rc-out="${esc(c.id)}" hidden></div>
        </div>`).join('') : `<div class="group"><p class="small-note">${L('مفيش مجموعات لسه — اكتب اسم وأنشئ واحدة.', 'No collections yet — type a name and create one.')}</p></div>`;

      // Adding a reference: the same byte check as every other upload, then measure once and keep it.
      cols.forEach((c) => {
        const input = list.querySelector(`#rc-file-${CSS.escape(c.id)}`);
        input?.addEventListener('change', async () => {
          const file = input.files && input.files[0];
          if (!file) return;
          const guard = await checkFile(file, { expect: 'image' }).catch(() => ({ ok: false, reason: 'read' }));
          if (!guard.ok) {
            // Same wording as the face swap panel, said where the file was picked, and the picker stops
            // reading "Add a reference" while the picked file is rejected.
            blocked[c.id] = `${reasonText(guard.reason, ar)} — ${file.name}`;
            input.value = '';
            say(blocked[c.id]);
            return;
          }
          delete blocked[c.id];
          const url = URL.createObjectURL(file);
          try {
            const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('decode')); i.src = url; });
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
            canvas.getContext('2d').drawImage(img, 0, 0);
            const analysis = analyseReference(canvas);
            const res = addItem(store.doc, c.id, { name: file.name, thumb: thumbFromImage(img), analysis: analysis.ok ? analysis : null });
            if (!res.ok) { say(res.reason === 'full' ? L(`المجموعة وصلت الحد (${res.limit}).`, `The collection is full (${res.limit}).`) : L('مقدرتش أضيف المرجع.', 'Could not add the reference.')); return; }
            store.commit('reference-add');
            say(L(`اتضاف «${file.name}».`, `Added “${file.name}”.`));
          } catch {
            say(L('الملف مش صورة مقروءة.', 'That file is not a readable image.'));
          } finally {
            URL.revokeObjectURL(url);
          }
        });
      });

      list.querySelectorAll('[data-rc-del]').forEach((b) => b.addEventListener('click', () => {
        const res = deleteCollection(store.doc, b.dataset.rcDel);
        if (res.ok) store.commit('reference-collection-delete');
        say(res.ok ? L('اتحذفت المجموعة.', 'Collection deleted.') : L('مقدرتش أحذفها.', 'Could not delete it.'));
      }));
      list.querySelectorAll('[data-rc-remove]').forEach((b) => b.addEventListener('click', () => {
        const [cid, iid] = b.dataset.rcRemove.split('|');
        const res = removeItem(store.doc, cid, iid);
        if (res.ok) store.commit('reference-remove');
        say(res.ok ? L('اتحذف المرجع.', 'Reference deleted.') : L('مقدرتش أحذفه.', 'Could not delete it.'));
      }));
      list.querySelectorAll('[data-rc-compare]').forEach((b) => b.addEventListener('click', () => {
        const [cid, iid] = b.dataset.rcCompare.split('|');
        const c = listCollections(store.doc).find((x) => x.id === cid);
        const item = c && c.items.find((x) => x.id === iid);
        const out = list.querySelector(`[data-rc-out="${CSS.escape(cid)}"]`);
        if (!item || !out) return;
        out.hidden = false;
        if (!item.analysis) { out.textContent = L('المرجع ده اتضاف من غير قياسات، فمفيش مقارنة رقمية.', 'This reference was added without measurements, so there is no numeric comparison.'); return; }
        const current = measureCurrent(store);
        if (!current || !current.ok) { out.textContent = L('التصميم مفيهوش حاجة تتقاس لسه — ضيف طبقات وبعدين قارن.', 'There is nothing in the design to measure yet — add layers, then compare.'); return; }
        const cmp = compareWithReference(item.analysis, current);
        // The numbers come from the comparison itself: each reference colour, the closest colour in the
        // design, and how close they are (the similarity is a percentage already).
        const rows = cmp.palette.map((p) => `${p.refHex} → ${p.nearHex || '—'} ${Math.round(p.similarity)}%`);
        out.textContent = `${L('أقرب ألوان التصميم للمرجع:', 'Closest colours in the design:')} ${rows.join(' · ')} — ${L('تشابه عام', 'overall')} ${cmp.paletteScore}%`;
      }));
    };

    root.querySelector('#rc-create')?.addEventListener('click', () => {
      const res = createCollection(store.doc, nameInput && nameInput.value);
      if (res.ok) { store.commit('reference-collection'); if (nameInput) nameInput.value = ''; say(L(`اتعملت «${res.collection.name}».`, `Created “${res.collection.name}”.`)); }
      else say(res.reason === 'duplicate' ? L('فيه مجموعة بالاسم ده.', 'A collection already has that name.') : L('اكتب اسم الأول.', 'Give it a name first.'));
    });

    paint();
  };

  return { title: L('مجموعات المراجع', 'Reference collections'), html, bind };
}
