// Compare panel (req. 158): the current design next to a version you saved (or the reference image),
// at the same scale, with a wipe slider and a plain count of what changed. The two pictures are real
// renders from the export path, so the comparison is between what would actually be exported.
import { getLang } from '../../core/i18n.js';
import { renderSide, compareDocs, describeDiff } from '../../engines/compare.js';

const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

export function compareSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const html = `
    <div class="group">
      <h3>${L('قارن بإيه', 'Compare against')}</h3>
      <div class="row wrap" style="gap:6px">
        <button class="chip on" data-src="version">${L('إصدار محفوظ', 'A saved version')}</button>
        <button class="chip" data-src="reference">${L('الصورة المرجع', 'The reference image')}</button>
      </div>
      <select class="input" id="cmp-version" style="margin-top:8px"></select>
      <div class="small-note" id="cmp-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group" id="cmp-view" hidden>
      <h3>${L('قبل / بعد', 'Before / after')}</h3>
      <div id="cmp-stage" dir="ltr" style="position:relative;border-radius:12px;overflow:hidden;border:1px solid var(--line);background:#0b0817">
        <img id="cmp-before" alt="${L('قبل', 'Before')}" style="display:block;width:100%;height:auto">
        <img id="cmp-after" alt="${L('بعد', 'After')}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain">
        <div id="cmp-clip" style="position:absolute;inset:0;overflow:hidden;width:50%">
          <img id="cmp-after-clip" alt="" style="display:block;width:100%;height:100%;object-fit:contain">
        </div>
        <div id="cmp-handle" style="position:absolute;top:0;bottom:0;width:2px;background:#a78bfa;left:50%"></div>
      </div>
      <label class="small-note" style="display:block;margin-top:8px">${L('اسحب: الشمال «بعد» واليمين «قبل»', 'Drag: left is after, right is before')}</label>
      <input type="range" id="cmp-range" dir="ltr" min="0" max="100" value="50" style="width:100%">
      <div class="small-note" id="cmp-summary"></div>
      <div class="small-note" id="cmp-detail" style="white-space:pre-wrap"></div>
    </div>`;

  function bind(root) {
    const state = root.querySelector('#cmp-state');
    const view = root.querySelector('#cmp-view');
    const select = root.querySelector('#cmp-version');
    let source = 'version';
    let versions = [];

    const paint = async () => {
      if (state) state.textContent = L('بيتحسب…', 'Rendering…');
      let beforeDoc = null;
      if (source === 'reference') {
        const ref = store.doc?.reference;
        if (!ref) {
          if (state) state.textContent = L('مفيش صورة مرجع محفوظة مع المشروع. من «مساعد التحليل» → «قارن بالمرجع» تقدر تضيفها.', 'No reference image is saved with this project. Add one from "Design analyst" → "Compare with the reference".');
          view.hidden = true;
          return;
        }
        beforeDoc = { width: ref.width || store.doc.width, height: ref.height || store.doc.height, layers: [{ id: 'ref', name: 'reference', type: 'raster', x: 0, y: 0, w: ref.width || store.doc.width, h: ref.height || store.doc.height, ops: [{ type: 'image', src: ref.src, x: 0, y: 0, w: ref.width || store.doc.width, h: ref.height || store.doc.height }] }] };
      } else {
        if (!versions.length) {
          if (state) state.textContent = L('مفيش إصدارات محفوظة لسه — «سجل الإصدارات» → «احفظ إصدار» وهتلاقيه هنا.', 'No saved versions yet — Versions → "Save a version" and it shows up here.');
          view.hidden = true;
          return;
        }
        const picked = select.value || versions[0].id;
        const entry = versions.find((v) => v.id === picked) || versions[0];
        try {
          beforeDoc = await store.readVersion(entry.id);
        } catch (err) {
          if (state) state.textContent = L('مقدرتش أفتح الإصدار ده.', 'Could not open that version.');
          view.hidden = true;
          return;
        }
      }
      const b = renderSide(beforeDoc);
      const a = renderSide(store.doc);
      if (!a.ok || !b.ok) {
        if (state) state.textContent = L('الرسم فشل — جرّب تقفل الطبقات الكبيرة.', 'Rendering failed — try hiding large layers.');
        view.hidden = true;
        return;
      }
      root.querySelector('#cmp-before').src = b.url;
      root.querySelector('#cmp-after').src = a.url;
      root.querySelector('#cmp-after-clip').src = a.url;
      view.hidden = false;
      const diff = source === 'reference' ? null : compareDocs(beforeDoc, store.doc);
      const summary = root.querySelector('#cmp-summary');
      const detail = root.querySelector('#cmp-detail');
      if (summary) {
        summary.textContent = source === 'reference'
          ? L('مقارنة بصرية مع المرجع — المسافة بين الصورتين هي الفرق.', 'A visual comparison with the reference — the gap between the two is the difference.')
          : describeDiff(diff, ar ? 'ar' : 'en');
      }
      if (detail) {
        detail.textContent = diff && diff.ok && diff.total
          ? [
              diff.added.length ? `${L('اتضافت', 'added')}: ${diff.added.slice(0, 6).join(' · ')}` : '',
              diff.removed.length ? `${L('اتشالت', 'removed')}: ${diff.removed.slice(0, 6).join(' · ')}` : '',
              ...diff.changed.slice(0, 8).map((c) => `${c.name}: ${c.from.x},${c.from.y} → ${c.to.x},${c.to.y}${c.resized ? ` · ${c.from.w}×${c.from.h} → ${c.to.w}×${c.to.h}` : ''}`)
            ].filter(Boolean).join('\n')
          : '';
      }
      if (state) state.textContent = L(`اتحسب — ${L('قبل', 'before')} ${b.width}×${b.height} · ${L('بعد', 'after')} ${a.width}×${a.height}`, `Rendered — before ${b.width}×${b.height} · after ${a.width}×${a.height}`);
      const range = root.querySelector('#cmp-range');
      const clip = root.querySelector('#cmp-clip');
      const handle = root.querySelector('#cmp-handle');
      const setWipe = (v) => {
        if (clip) clip.style.width = `${v}%`;
        if (handle) handle.style.left = `${v}%`;
      };
      range?.addEventListener('input', () => setWipe(Number(range.value)));
      setWipe(Number(range?.value || 50));
    };

    root.querySelectorAll('[data-src]').forEach((btn) => {
      btn.addEventListener('click', () => {
        source = btn.dataset.src;
        root.querySelectorAll('[data-src]').forEach((b) => b.classList.toggle('on', b === btn));
        const sel = root.querySelector('#cmp-version');
        if (sel) sel.style.display = source === 'version' ? '' : 'none';
        paint();
      });
    });
    select?.addEventListener('change', paint);

    (async () => {
      try { versions = await store.listVersions(); } catch { versions = []; }
      if (select) {
        select.innerHTML = versions.length
          ? versions.map((v) => `<option value="${v.id}">${esc(v.label || v.name || v.id)}${v.at ? ` · ${new Date(v.at).toLocaleDateString('ar-EG')}` : ''}</option>`).join('')
          : `<option>${L('مفيش إصدارات محفوظة', 'No saved versions')}</option>`;
      }
      paint();
    })();
  }
  return { title: L('مقارنة قبل/بعد', 'Before / after'), html, bind };
}
