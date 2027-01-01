// Local edit panel (req. 20): take the part you selected and change only that part.
// The region comes from the current selection (or the whole layer), the values live on the layer, and
// every edit can be removed later — nothing is baked into the pixels.
import { getLang } from '../../core/i18n.js';
import { describeControl } from '../../engines/retouch-units.js';
import { slider, bindSlider, bindDesc } from '../ui-kit.js';
import { emptyEditValues, describeEdit, hasLocalEdits, toLayerSpace } from '../../engines/local-edit.js';

export function localEditSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const layer = store.active;
  if (!layer) {
    return { title: L('تعديل جزء', 'Edit a part'), html: `<p class="small-note">${L('اختار طبقة الأول.', 'Select a layer first.')}</p>`, bind: () => {} };
  }
  const sel = store.selection;
  const hasSelection = !!(sel && sel.active);
  const points = hasSelection ? store.selectionPoints() : null;
  const shape = points && points.length >= 3
    ? { kind: 'polygon', points: toLayerSpace(layer, points) }
    : null;
  const bounds = sel && sel.bounds ? sel.bounds : null;
  const v = emptyEditValues();
  const edits = Array.isArray(layer.localEdits) ? layer.localEdits : [];

  const regionText = shape
    // The size is isolated LTR: in an RTL sentence «600×260» was reading as «260×600».
    ? L(`منطقة محددة (${points.length} نقطة) — <span dir="ltr" style="unicode-bidi:isolate">${Math.round(bounds?.w || 0)}×${Math.round(bounds?.h || 0)}</span>`, `Selected region (${points.length} points) — <span dir="ltr" style="unicode-bidi:isolate">${Math.round(bounds?.w || 0)}×${Math.round(bounds?.h || 0)}</span>`)
    : L('مفيش تحديد — التعديل هيتطبق على الطبقة كلها', 'No selection — the edit applies to the whole layer');

  const html = `
    <div class="group">
      <h3>${L('الجزء اللي هيتعدّل', 'The part being edited')}</h3>
      <p class="small-note" id="le-region">${regionText}</p>
      <p class="small-note">${L('لو عايز جزء معيّن: اقفل اللوحة، ارسم تحديد (مستطيل أو حبل) على القطعة اللي عايزها، وارجع هنا.', 'Want a specific part? Close this panel, draw a selection (rectangle or lasso) around it, then come back.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:6px">
        <button class="btn" id="le-all">${L('استخدم الطبقة كلها', 'Use the whole layer')}</button>
        <button class="btn" id="le-deselect">${L('شيل التحديد', 'Clear the selection')}</button>
      </div>
    </div>
    <div class="group">
      <h3>${L('التعديل', 'The edit')}</h3>
      ${slider({ desc: '', id: 'le-brightness', label: L('السطوع', 'Brightness'), value: v.brightness, min: -100, max: 100 })}
      ${slider({ desc: '', id: 'le-contrast', label: L('التباين', 'Contrast'), value: v.contrast, min: -100, max: 100 })}
      ${slider({ desc: '', id: 'le-saturation', label: L('التشبع', 'Saturation'), value: v.saturation, min: -100, max: 100 })}
      ${slider({ desc: '', id: 'le-hue', label: L('درجة اللون', 'Hue'), value: v.hue, min: -180, max: 180 })}
      ${slider({ desc: '', id: 'le-blur', label: L('تنعيم (بلور)', 'Blur'), value: v.blur, min: 0, max: 40 })}
      ${slider({ desc: '', id: 'le-feather', label: L('نعومة الحواف', 'Edge softness'), value: v.feather, min: 0, max: 120 })}
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="le-apply">${L('طبّق على الجزء', 'Apply to the part')}</button>
        <button class="btn" id="le-reset">${L('صفّر القيم', 'Reset the values')}</button>
      </div>
      <div class="small-note" id="le-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${L('تعديلات محفوظة على الطبقة', 'Edits stored on this layer')}</h3>
      <div class="small-note" id="le-count"></div>
      <div class="list-plain" id="le-list"></div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn" id="le-clear">${L('شيل كل التعديلات', 'Remove all the edits')}</button>
      </div>
      <p class="small-note" style="margin-top:8px">${L('التعديل مش محروق في الصورة: بيتخزن على الطبقة ويتحسب كل مرة، فتقدر تشيله في أي وقت — والتصدير بيطلع بالنتيجة.', 'The edit is not baked into the pixels: it is stored on the layer and re-applied on every render, so it can be removed at any time — and the export carries the result.')}</p>
    </div>`;

  function bind(root) {
    for (const id of ['le-brightness','le-contrast','le-saturation','le-hue','le-blur','le-feather']) {
      bindDesc(root, id, (v) => { const d = describeControl(id, v); return d ? { text: d.text, formula: d.formula } : ''; });
    }
    const state = root.querySelector('#le-state');
    const values = { ...v };
    let useWholeLayer = !shape;

    bindSlider(root, 'le-brightness', (x) => { values.brightness = x; });
    bindSlider(root, 'le-contrast', (x) => { values.contrast = x; });
    bindSlider(root, 'le-saturation', (x) => { values.saturation = x; });
    bindSlider(root, 'le-hue', (x) => { values.hue = x; });
    bindSlider(root, 'le-blur', (x) => { values.blur = x; });
    bindSlider(root, 'le-feather', (x) => { values.feather = x; });

    const renderList = () => {
      const list = root.querySelector('#le-list');
      const count = root.querySelector('#le-count');
      const rows = Array.isArray(store.active?.localEdits) ? store.active.localEdits : [];
      if (count) count.textContent = rows.length ? L(`${rows.length} تعديل على الطبقة`, `${rows.length} edit(s) on this layer`) : L('مفيش تعديلات على الطبقة دي.', 'No edits on this layer.');
      if (!list) return;
      list.innerHTML = rows.map((e) => `
        <li style="display:block">
          <div class="row" style="gap:8px;align-items:baseline">
            <span style="flex:1;font-size:12px">${describeEdit(e, ar)}</span>
            <button class="chip" data-del="${e.id}">${L('شيل', 'Remove')}</button>
          </div>
        </li>`).join('');
      list.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
        const res = store.removeLocalEdit(b.dataset.del);
        if (state) state.textContent = res.ok ? L('التعديل اتشال.', 'The edit was removed.') : L('مش لاقي التعديل ده.', 'That edit is not there.');
        renderList();
      }));
    };

    root.querySelector('#le-all')?.addEventListener('click', () => {
      useWholeLayer = true;
      const r = root.querySelector('#le-region');
      if (r) r.textContent = L('التعديل هيتطبق على الطبقة كلها', 'The edit applies to the whole layer');
      if (state) state.textContent = L('تمام — كله.', 'Okay — the whole layer.');
    });

    root.querySelector('#le-deselect')?.addEventListener('click', () => {
      store.selection?.clear?.();
      store.bus?.emit('selection:changed');
      store.bus?.emit('doc:changed', store.doc);
      if (state) state.textContent = L('التحديد اتشال.', 'The selection was cleared.');
    });

    root.querySelector('#le-reset')?.addEventListener('click', () => {
      Object.assign(values, emptyEditValues());
      ['brightness', 'contrast', 'saturation', 'hue', 'blur', 'feather'].forEach((k) => {
        const el = root.querySelector(`#le-${k}`);
        if (el) { el.value = String(values[k]); el.dispatchEvent(new Event('input', { bubbles: true })); }
      });
      if (state) state.textContent = L('القيم رجعت صفر.', 'The values are back to zero.');
    });

    root.querySelector('#le-apply')?.addEventListener('click', () => {
      const editShape = useWholeLayer || !shape ? { kind: 'all' } : shape;
      const res = store.addLocalEdit({
        shape: editShape,
        inverted: !!(sel && sel.inverted) && !useWholeLayer && !!shape,
        ...values
      });
      if (!res.ok) {
        state.textContent = res.reason === 'noChange'
          ? L('مفيش تغيير — حرّك قيمة واحدة على الأقل.', 'No change — move at least one value.')
          : res.reason === 'noPixels'
            ? L('الطبقة دي مفيهاش بكسلات تتعدّل.', 'This layer has no pixels to edit.')
            : L('مفيش طبقة محددة.', 'No layer is selected.');
        return;
      }
      state.textContent = L(`اتطبق على ${editShape.kind === 'all' ? 'الطبقة كلها' : 'الجزء المحدد'} — تراجع واحد بيشيله، وهو محفوظ على الطبقة.`, `Applied to ${editShape.kind === 'all' ? 'the whole layer' : 'the selected part'} — one undo removes it, and it stays on the layer.`);
      renderList();
    });

    root.querySelector('#le-clear')?.addEventListener('click', () => {
      const res = store.clearLocalEdits();
      state.textContent = res.ok ? L(`اتشالوا ${res.removed} تعديل.`, `${res.removed} edit(s) removed.`) : L('مفيش تعديلات تتشال.', 'There are no edits to remove.');
      renderList();
    });

    if (hasLocalEdits(layer)) renderList();
    else renderList();
  }

  return { title: L('تعديل جزء من الصورة', 'Edit a part of the picture'), html, bind };
}
