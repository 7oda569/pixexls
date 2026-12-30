// Asset health panel (req. 280): what in this design cannot be drawn, and one honest way out for
// each item. Nothing is replaced silently — the placeholder is striped and carries the layer name.
import { getLang } from '../../core/i18n.js';
import { esc } from '../ui-kit.js';
import { scanAssets, relinkLayer, usePlaceholder, dropLayer } from '../../engines/asset-health.js';
import { checkFile, reasonText } from '../../engines/file-guard.js';

export function assetsSheet(store, deps = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const html = `
    <div class="group">
      <h3>${L('فحص الأصول', 'Asset check')}</h3>
      <p class="small-note">${L('بيدوّر على الطبقات اللي صورتها أو ملفها مش قادر يتقري (مصدر ناقص، ملف مبتور، أو رابط برّه المشروع)، وبيديك لكل واحدة طريق واضح. مش بيغيّر حاجة من نفسه.', 'Finds the layers whose picture or file cannot be read (missing source, truncated file, or a link that points outside the project) and gives each one a clear way out. It never changes anything by itself.')}</p>
      <button class="btn primary" id="ah-scan">${L('افحص دلوقتي', 'Check now')}</button>
      <p class="small-note" id="ah-summary"></p>
    </div>
    <div id="ah-list"></div>`;

  const bind = (root) => {
    const list = root.querySelector('#ah-list');
    const summary = root.querySelector('#ah-summary');
    const run = async () => {
      summary.textContent = L('بيفحص…', 'Checking…');
      const r = await scanAssets(store.doc);
      if (!r.problems.length) {
        list.innerHTML = '';
        summary.textContent = L(`تمام — ${r.checked} أصل اتفحص من ${r.total} طبقة، مفيش حاجة مكسورة.`, `All good — ${r.checked} assets checked across ${r.total} layers, nothing broken.`);
        return;
      }
      summary.textContent = L(`${r.problems.length} مشكلة في ${r.checked} أصل مفحوص.`, `${r.problems.length} problem(s) across ${r.checked} checked assets.`);
      list.innerHTML = r.problems.map((p) => `
        <div class="group" data-ah="${esc(p.layerId)}">
          <h3>${esc(p.name)}</h3>
          <p class="small-note">${esc(p.kind)} · ${esc(p.reason)} — ${esc(p.detail)}</p>
          <div class="row wrap">
            ${p.warnOnly ? '' : `<input type="file" accept="image/*,video/*" data-ah-file="${esc(p.layerId)}" class="input">`}
            ${p.warnOnly ? '' : `<button class="btn" data-ah-relink="${esc(p.layerId)}">${L('اربط الملف ده', 'Link this file')}</button>`}
            ${p.warnOnly ? '' : `<button class="btn" data-ah-ph="${esc(p.layerId)}">${L('حطّ بديل واضح', 'Use a clear placeholder')}</button>`}
            <button class="btn" data-ah-drop="${esc(p.layerId)}">${L('احذف الطبقة', 'Delete the layer')}</button>
          </div>
        </div>`).join('');
      list.querySelectorAll('[data-ah-relink]').forEach((b) => b.addEventListener('click', async () => {
        const id = b.dataset.ahRelink;
        const input = list.querySelector(`[data-ah-file="${id}"]`);
        const file = input && input.files && input.files[0];
        if (!file) { summary.textContent = L('اختار ملف الأول.', 'Pick a file first.'); return; }
        // Same rule as everywhere else (req. 336): the bytes decide the type, not the extension.
        const guard = await checkFile(file).catch(() => ({ ok: false, reason: 'read' }));
        if (!guard.ok) {
          summary.textContent = `${reasonText(guard.reason, ar)} — ${file.name}`;
          return;
        }
        const res = await relinkLayer(store, id, file);
        summary.textContent = res.ok ? L('الملف اتربط والطبقة رجعت ترسم.', 'File linked and the layer draws again.') : L(`مقدرتش أربطه: ${res.reason}`, `Could not link it: ${res.reason}`);
        await run();
      }));
      list.querySelectorAll('[data-ah-ph]').forEach((b) => b.addEventListener('click', async () => {
        const res = usePlaceholder(store, b.dataset.ahPh);
        summary.textContent = res.ok ? L('حطّيت بديل مخطّط باسم الطبقة — باين إنه بديل.', 'Placeholder in place, striped and named — it reads as a placeholder.') : L('الطبقة مش موجودة.', 'That layer is gone.');
        await run();
        deps.refresh?.();
      }));
      list.querySelectorAll('[data-ah-drop]').forEach((b) => b.addEventListener('click', async () => {
        dropLayer(store, b.dataset.ahDrop);
        await run();
        deps.refresh?.();
      }));
    };
    root.querySelector('#ah-scan').addEventListener('click', run);
    run();
  };
  return { title: L('فحص الأصول', 'Asset check'), html, bind };
}
