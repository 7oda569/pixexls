// Asset search panel (reqs 242 and 243): search the document's images by what they are — colour,
// light, shape, name — and find the ones that look like a chosen one, with the reason and the score.
import { getLang } from '../../core/i18n.js';
import { indexAssets, searchAssets, similarAssets } from '../../engines/asset-index.js';

export function assetSearchSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  let index = [];
  let results = [];
  let mode = 'search';
  let baseId = null;

  const html = `
    <div class="group">
      <h3>${L('بحث الأصول', 'Asset search')}</h3>
      <p class="small-note">${L('البحث بيقرا الكلمة كخاصية مقاسة: لون («أزرق»)، سطوع («غامق»)، شكل («مربع/عريض/طويل»)، نوع («صورة»)، أو جزء من الاسم. وكل نتيجة بتقول ليه اتطابقت.', 'The query is read as a measured property: a colour (“blue”), light (“dark”), shape (“square/wide/tall”), type (“image”), or part of the name. Every result says why it matched.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <input class="input" id="as-q" type="search" placeholder="${L('أزرق غامق · مربع · logo', 'dark blue · square · logo')}" style="flex:1;min-width:180px" aria-label="${L('كلمة البحث', 'Search query')}">
        <button class="btn primary" id="as-go">${L('ابحث', 'Search')}</button>
        <button class="btn" id="as-index">${L('افهرس من جديد', 'Re-index')}</button>
      </div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="as-m-search">${L('بحث بالخاصية', 'Search by property')}</button>
        <button class="btn" id="as-m-similar">${L('تشابه بصري', 'Visual similarity')}</button>
      </div>
      <div class="small-note">${L('«تشابه بصري» بيقارن صورة مختارة بباقي صور المستند بمسافة اللون والشكل والضوء — من غير ما تكتب كلمة.', '“Visual similarity” compares one chosen image with the document’s other images by colour, shape and light distance — no words needed.')}</div>
      <div class="small-note">${L('الصور بس هي اللي بتتقارن. الطبقة اللي بتملا الكانفس (الخلفية) مستثناة — دي ورق التصميم مش صورة جوّاه، فلو عندك صورة واحدة بس مش هتلاقي حاجة تتقارن بيها.', 'Only pictures are compared. The layer that fills the canvas (the backdrop) is excluded — it is the paper, not a picture inside the design — so with a single picture there is nothing to compare it with.')}</div>
      <div class="small-note" id="as-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group" id="as-body" hidden>
      <h3 id="as-title"></h3>
      <ul class="list-plain" id="as-list"></ul>
      <div class="small-note" id="as-note"></div>
    </div>`;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function render(root) {
    const body = root.querySelector('#as-body');
    const list = root.querySelector('#as-list');
    const title = root.querySelector('#as-title');
    const note = root.querySelector('#as-note');
    if (!body || !list) return;
    body.hidden = false;
    if (title) title.textContent = mode === 'similar'
      ? L(`شبه «${index.find((a) => a.id === baseId)?.name || ''}»`, `Like “${index.find((a) => a.id === baseId)?.name || ''}”`)
      : L('النتايج', 'Results');
    if (!results.length) {
      list.innerHTML = `<li><span>${L('مفيش نتيجة', 'No results')}</span><span class="small-note">${L(`${index.length} أصل مفهرس`, `${index.length} assets indexed`)}</span></li>`;
    } else {
      list.innerHTML = results.map((a) => `<li>
        <span>${esc(a.name || a.id)}</span>
        <span class="small-note">
          <span dir="ltr">${a.w}×${a.h}</span> · <span dir="ltr">${a.score}</span> ${L('نقطة', 'pts')} · ${esc((a.why || []).join(' · ')).replace(/#[0-9a-fA-F]{6}/g, (m) => `<span dir="ltr">${m}</span>`)}
          <button class="btn" data-as-similar="${esc(a.id)}" style="margin-inline-start:6px">${L('شبه ده', 'Like this')}</button>
        </span>
      </li>`).join('');
    }
    if (note) {
      note.textContent = mode === 'similar'
        ? L('الترتيب من القريب للبعيد بمسافة اللون والشكل والضوء — مش تخمين.', 'Ordered nearest first by colour, shape and light distance — not a guess.')
        : L('النتايج مرتبة بقوة المطابقة، وكل صف بيقول سبب المطابقة.', 'Results are ordered by match strength, and each row says why it matched.');
    }
  }

  function bind(root) {
    const build = () => { index = indexAssets(store.doc); return index; };
    build();
    const state = root.querySelector('#as-state');
    if (state) state.textContent = L(`${index.length} أصل مفهرس (طبقات صور من غير الخلفية).`, `${index.length} assets indexed (image layers, backdrop excluded).`);

    root.querySelector('#as-index')?.addEventListener('click', () => {
      build();
      const s = root.querySelector('#as-state');
      if (s) s.textContent = L(`${index.length} أصل مفهرس.`, `${index.length} assets indexed.`);
    });
    root.querySelector('#as-go')?.addEventListener('click', () => {
      const q = root.querySelector('#as-q')?.value || '';
      mode = 'search';
      baseId = null;
      results = searchAssets(q, index);
      const s = root.querySelector('#as-state');
      if (s) s.textContent = L(`${results.length} نتيجة من ${index.length} أصل.`, `${results.length} results out of ${index.length} assets.`);
      render(root);
    });
    root.querySelector('#as-q')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') root.querySelector('#as-go')?.click();
    });
    // Long-press on a result finds the ones that look like it (req. 243), via a dedicated button per row.
    root.addEventListener('click', (e) => {
      const btn = e.target.closest?.('[data-as-similar]');
      if (!btn) return;
      baseId = btn.dataset.asSimilar;
      mode = 'similar';
      results = similarAssets(index, baseId, 5);
      render(root);
    });
    // Similarity as its own mode, not a hidden button on a row: pick the active image layer (or any
    // row's «شبه ده») and the panel lists the nearest ones with the distance it used.
    root.querySelector('#as-m-similar')?.addEventListener('click', () => {
      const st = root.querySelector('#as-state');
      const activeId = store.doc?.activeLayerId;
      const base = index.find((a) => a.layerId === activeId) || index[0];
      if (!base) {
        if (st) st.textContent = L('مفيش صور مفهرسة — الخلفية مش محسوبة، فضيف صورة تانية على الكانفس (صورتين على الأقل عشان المقارنة تبقى ليها معنى).', 'No images indexed — the backdrop does not count, so add another picture to the canvas (two at least, so there is something to compare).');
        return;
      }
      baseId = base.id;
      mode = 'similar';
      results = similarAssets(index, baseId, 5);
      if (st) st.textContent = L(`أقرب ${results.length} صورة لـ«${base.name}» من ${index.length} أصل.`, `The ${results.length} nearest to “${base.name}” out of ${index.length} assets.`);
      render(root);
    });
    root.querySelector('#as-m-search')?.addEventListener('click', () => {
      mode = 'search';
      baseId = null;
      const q = root.querySelector('#as-q')?.value || '';
      results = q ? searchAssets(q, index) : [];
      render(root);
    });
    render(root);
  }

  return { title: L('بحث الأصول والتشابه', 'Asset search and similarity'), html, bind };
}
