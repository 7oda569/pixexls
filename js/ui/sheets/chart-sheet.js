// Charts panel (req. 67): paste numbers, pick a shape, and the chart lands on the canvas as a layer
// that keeps its data — so a chart can be corrected later instead of redrawn from scratch.
import { getLang } from '../../core/i18n.js';
import { CHART_TYPES, parseRowsReport, renderChart } from '../../engines/chart-engine.js';

export function chartSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const active = store.active;
  const saved = active && active.chart ? active.chart : null;
  // `raw` is the text as typed, so a line that did not parse is still there when the panel reopens —
  // rebuilding the box from the parsed rows used to throw those lines away for good.
  const initial = saved && saved.raw
    ? saved.raw
    : saved && saved.rows
      ? saved.rows.map((r) => (r.label ? `${r.label}, ${r.value}` : String(r.value))).join('\n')
      : L('يناير, 12\nفبراير, 19\nمارس, 8\nأبريل, 15', 'January, 12\nFebruary, 19\nMarch, 8\nApril, 15');

  const html = `
    <div class="group">
      <h3>${L('البيانات', 'The data')}</h3>
      <p class="small-note">${L('سطر لكل صف: «اسم, رقم» أو رقم لوحده. بتقبل اللصق من جدول (فواصل/تاب).', 'One row per line: "label, number", or a number alone. Paste from a spreadsheet (commas or tabs).')}</p>
      <textarea class="input" id="ch-data" rows="6" style="font-family:ui-monospace,monospace;direction:ltr;text-align:left">${initial}</textarea>
      <input class="input" id="ch-title" placeholder="${L('عنوان الرسم (اختياري)', 'Chart title (optional)')}" value="${saved && saved.title ? saved.title : ''}">
    </div>
    <div class="group">
      <h3>${L('الشكل', 'The shape')}</h3>
      <div class="row wrap" style="gap:6px" id="ch-types">
        ${CHART_TYPES.map((t) => `<button class="chip ${(saved ? saved.type : 'bar') === t.id ? 'on' : ''}" data-type="${t.id}">${ar ? t.ar : t.en}</button>`).join('')}
      </div>
      <div class="row wrap" style="gap:6px;margin-top:8px;align-items:center">
        <label class="small-note" style="flex:1;min-width:90px">${L('المقاس', 'Size')}</label>
        <input class="input" id="ch-w" type="number" min="200" max="4000" value="${saved && saved.width ? saved.width : 900}" style="width:90px">
        <span class="small-note">×</span>
        <input class="input" id="ch-h" type="number" min="120" max="4000" value="${saved && saved.height ? saved.height : 560}" style="width:90px">
      </div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn" id="ch-preview">${L('معاينة', 'Preview')}</button>
        <button class="btn primary" id="ch-add">${L('أضف للتصميم', 'Add to the design')}</button>
      </div>
      <div class="small-note" id="ch-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group" id="ch-view" hidden>
      <h3>${L('المعاينة', 'Preview')}</h3>
      <img id="ch-img" alt="" style="width:100%;border-radius:10px;border:1px solid var(--line);background:#000">
      <div class="small-note" id="ch-count"></div>
    </div>`;

  function bind(root) {
    const dataEl = root.querySelector('#ch-data');
    const titleEl = root.querySelector('#ch-title');
    const wEl = root.querySelector('#ch-w');
    const hEl = root.querySelector('#ch-h');
    const state = root.querySelector('#ch-state');
    const view = root.querySelector('#ch-view');
    const img = root.querySelector('#ch-img');
    const count = root.querySelector('#ch-count');
    let type = saved ? saved.type : 'bar';

    root.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => {
      type = b.dataset.type;
      root.querySelectorAll('[data-type]').forEach((x) => x.classList.toggle('on', x === b));
    }));

    const spec = () => ({
      type,
      rows: parseRowsReport(dataEl.value).rows,
      skipped: parseRowsReport(dataEl.value).skipped,
      title: titleEl.value.trim(),
      width: Number(wEl.value) || 900,
      height: Number(hEl.value) || 560,
      colors: (store.doc && store.doc.chartColors) || undefined
    });

    const skippedNote = (s) => {
      if (!s.skipped || !s.skipped.length) return '';
      const list = s.skipped.slice(0, 3).map((k) => `«${k.line}»`).join(' · ');
      const more = s.skipped.length > 3 ? L(` و${s.skipped.length - 3} كمان`, ` and ${s.skipped.length - 3} more`) : '';
      return L(`${s.skipped.length} صف اتخطى (مفيش رقم فيه): ${list}${more} — الصفوف دي لسه في الخانة، عدّلها وأعد المعاينة.`,
        `${s.skipped.length} row(s) skipped (no number): ${list}${more} — they are still in the box; fix them and preview again.`);
    };

    const draw = () => {
      const s = spec();
      if (!s.rows.length) {
        if (state) state.textContent = L('مفيش أرقام مفهومة في البيانات.', 'No readable numbers in that data.') + (s.skipped.length ? ` ${skippedNote(s)}` : '');
        return null;
      }
      const canvas = renderChart(s);
      img.src = canvas.toDataURL('image/png');
      view.hidden = false;
      if (count) count.textContent = L(`${s.rows.length} صف · ${s.width}×${s.height}`, `${s.rows.length} rows · ${s.width}×${s.height}`);
      if (state) state.textContent = skippedNote(s);
      return canvas;
    };

    root.querySelector('#ch-preview')?.addEventListener('click', () => { draw(); });

    root.querySelector('#ch-add')?.addEventListener('click', () => {
      const canvas = draw();
      if (!canvas) return;
      const s = spec();
      store.addImageLayer(canvas.toDataURL('image/png'), s.width, s.height, s.title || L('رسم بياني', 'Chart'));
      // The spec rides on the layer: selecting it later reopens this panel with the same numbers.
      const layer = store.active;
      if (layer) {
        layer.chart = { type: s.type, rows: s.rows, raw: dataEl.value, skipped: s.skipped, title: s.title, width: s.width, height: s.height };
        store.commit('chart-layer');
      }
      if (state) state.textContent = L('اتضاف كطبقة — تقدر ترجع بـUndo، أو تفتحه من هنا وتعدّل الأرقام.', 'Added as a layer — undoable, and selecting it reopens these numbers here.');
      store.bus.emit('toast', L('الرسم اتضاف للتصميم', 'The chart was added'), true);
    });

    draw();
  }
  return { title: L('رسوم وجداول', 'Charts and tables'), html, bind };
}
