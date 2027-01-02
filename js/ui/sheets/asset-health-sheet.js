// «صحة الأصول» — the layers whose picture cannot be drawn any more, each with a way out.
// A missing asset is not a mystery: it is a blank layer the person cannot explain. The scan names it,
// and the three fixes never guess — re-link the file, drop a placeholder that says it is one, or delete
// the layer. Nothing leaves the device, and nothing is deleted without a press.
import { getLang } from '../../core/i18n.js';
import { scanAssets, relinkLayer, usePlaceholder, dropLayer } from '../../engines/asset-health.js';

export function assetHealthSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const reasonText = (p) => {
    if (p.reason === 'missingSource') return L('مصدر الصورة مش موجود', 'the picture source is gone');
    if (p.reason === 'unreadable') return L('البايتات موجودة بس مش بتتقري', 'the bytes are there but do not decode');
    if (p.reason === 'external') return L('بيشاور على حاجة برّه ملف المشروع', 'it points outside the project file');
    if (p.reason === 'missingFont') return L('الخط مش في المشروع', 'the font is not in the project');
    return p.detail || p.reason;
  };

  const html = `
    <div class="group">
      <h3>${L('صحة الأصول', 'Asset health')}</h3>
      <p class="small-note">${L('بيدوّر على الطبقات اللي مش قادرة ترسم — مصدر ناقص أو بايتات مش بتتقري — ويدّي كل واحدة مخرج. الفحص على جهازك، ومفيش حاجة بتتمسح من غير ما تدوس.', 'Finds the layers that cannot draw — a missing source or bytes that do not decode — and gives each one a way out. The scan runs on your device, and nothing is deleted without a press.')}</p>
      <div class="row wrap" style="gap:8px;margin-top:8px">
        <button class="btn" id="ah-scan" type="button">${L('افحص المشروع', 'Scan the project')}</button>
        <span class="small-note" id="ah-state" role="status" aria-live="polite"></span>
      </div>
    </div>
    <div class="group">
      <div id="ah-list"></div>
    </div>`;

  function bind(root) {
    const list = root.querySelector('#ah-list');
    const state = root.querySelector('#ah-state');
    const btn = root.querySelector('#ah-scan');
    let current = [];

    const paint = () => {
      if (!current.length) {
        list.innerHTML = `<div class="small-note" style="color:#63c47a">${L('مفيش أصل ناقص — كل الطبقات قادرة ترسم.', 'No missing assets — every layer can draw.')}</div>`;
        return;
      }
      list.innerHTML = current.map((p) => `<div class="group" style="margin:0 0 8px;padding:8px 10px" data-ah-row="${p.layerId}" data-ah-op="${p.opIndex ?? ''}">
        <div style="font-weight:600;font-size:13px">${String(p.name || p.layerId).replace(/[<>&]/g, '')}</div>
        <div class="small-note" style="margin-top:2px">${reasonText(p)}${p.warnOnly ? L(' — تحذير بس، مش بيمنع الرسم', ' — a warning only, it still draws') : ''}</div>
        ${p.warnOnly ? '' : `<div class="row wrap" style="gap:6px;margin-top:6px">
          <button class="btn" data-ah-act="relink" type="button">${L('اربط ملف', 'Re-link a file')}</button>
          <button class="btn" data-ah-act="placeholder" type="button">${L('حط بديل مؤقت', 'Use a placeholder')}</button>
          <button class="btn" data-ah-act="drop" type="button">${L('امسح الطبقة', 'Delete the layer')}</button>
        </div>`}
      </div>`).join('');
    };

    const scan = async () => {
      btn.disabled = true;
      state.textContent = L('بيفحص…', 'Scanning…');
      try {
        const r = await scanAssets(store.doc);
        current = r.problems || [];
        state.textContent = current.length
          ? L(`اتفحص ${r.checked} من ${r.total} طبقة — ${current.length} محتاجة تصرّف.`, `${r.checked} of ${r.total} layers checked — ${current.length} need a decision.`)
          : L(`اتفحص ${r.checked} من ${r.total} طبقة — مفيش مشاكل.`, `${r.checked} of ${r.total} layers checked — nothing wrong.`);
        paint();
      } catch (err) {
        state.textContent = L('الفحص وقع: ', 'The scan failed: ') + String((err && err.message) || err);
      } finally {
        btn.disabled = false;
      }
    };

    root.querySelector('#ah-scan').addEventListener('click', scan);

    list.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ah-act]');
      if (!b) return;
      const row = b.closest('[data-ah-row]');
      const layerId = row?.dataset.ahRow;
      const act = b.dataset.ahAct;
      if (!layerId) return;
      if (act === 'drop') {
        dropLayer(store, layerId);
        await scan();
        return;
      }
      if (act === 'placeholder') {
        usePlaceholder(store, layerId);
        await scan();
        return;
      }
      // Re-link: open the picker, then hand the file straight to the engine.
      const pick = document.createElement('input');
      pick.type = 'file';
      pick.accept = 'image/*';
      pick.addEventListener('change', async () => {
        const f = pick.files && pick.files[0];
        if (!f) return;
        await relinkLayer(store, layerId, f);
        await scan();
      });
      pick.click();
    });

    scan();
  }

  return { title: L('صحة الأصول', 'Asset health'), html, bind };
}
