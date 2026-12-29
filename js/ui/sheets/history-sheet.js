// The step history: every commit with its label, newest last, and a click to jump back to any step.
import { t, getLang } from '../../core/i18n.js';
import { esc } from '../ui-kit.js';

// Labels are commit keys; the common ones read as Arabic, anything else shows its key rather than a
// made-up name (the user asked for no invented labels).
const AR = {
  start: 'البداية',
  'add-layer': 'إضافة طبقة',
  'delete-layer': 'حذف طبقة',
  'duplicate-layer': 'نسخ طبقة',
  'reorder-layer': 'ترتيب طبقات',
  'text-runs-clear': 'مسح تنسيق النص',
  'text-run': 'تنسيق جزء نص',
  'layer-props': 'خصائص طبقة',
  'layer-add': 'إضافة طبقة',
  'layer-delete': 'حذف طبقة',
  'layer-move': 'تحريك طبقة',
  'layer-opacity': 'شفافية',
  'layer-blend': 'بلند',
  'layer-rename': 'تسمية',
  'text-value': 'تعديل نص',
  'text-size': 'مقاس نص',
  'text-color': 'لون نص',
  'text-style': 'ستايل نص',
  'text-fit': 'تظبيط النص للصندوق',
  'brush-stroke': 'ضربة فرشاة',
  'shape-add': 'إضافة شكل',
  'guide-add': 'إضافة دليل',
  'guide-remove': 'حذف دليل',
  'guide-move': 'تحريك دليل',
  'fx-preset-batch': 'ستايل تأثيرات',
  'crop': 'قص',
  resize: 'تغيير مقاس',
  rotate: 'تدوير',
  mask: 'ماسك',
  filter: 'فلتر',
  undo: 'تراجع'
};
const EN = {
  start: 'Start', 'add-layer': 'Add layer', 'delete-layer': 'Delete layer', 'duplicate-layer': 'Duplicate layer',
  'reorder-layer': 'Reorder layers', 'layer-props': 'Layer properties', 'layer-add': 'Add layer', 'layer-delete': 'Delete layer',
  'layer-move': 'Move layer', 'text-value': 'Edit text', 'text-style': 'Text style', 'text-fit': 'Fit text',
  'guide-add': 'Add guide', 'guide-move': 'Move guide', 'fx-preset-batch': 'Effect preset', crop: 'Crop',
  resize: 'Resize', rotate: 'Rotate', mask: 'Mask', filter: 'Filter', undo: 'Undo'
};

export function historySheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const dict = ar ? AR : EN;
  const steps = store.historyList();
  const activeAt = steps.findIndex((s) => s.active);
  const html = `
    <div class="group">
      <h3>${L('خطوات العمل', 'Steps')}</h3>
      <p class="small-note">${L(`كل خطوة بتتسجل باسمها — ${steps.length} خطوة، وإنت دلوقتي على رقم ${activeAt + 1}. الضغط على أي خطوة بيرجّع التصميم لحالتها (وممكن ترجع لقدام تاني).`, `Every step is recorded with its name — ${steps.length} steps, you are on ${activeAt + 1}. Clicking a step puts the design back in that state (and you can come forward again).`)}</p>
      <ul class="list-plain" id="hist-list" style="max-height:46vh;overflow:auto">
        ${steps.slice().reverse().map((s) => `
          <li style="display:flex;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.06)">
            <span class="mono" style="min-width:28px;opacity:.6">${s.index + 1}</span>
            <span style="flex:1">${esc(dict[s.label] || s.label)}</span>
            <button class="chip ${s.active ? 'on' : ''}" data-hist="${s.index}" ${s.active ? 'disabled' : ''}>${s.active ? L('إنت هنا', 'you are here') : L('ارجع هنا', 'go here')}</button>
          </li>`).join('')}
      </ul>
    </div>`;

  const bind = (root) => {
    root.querySelectorAll('[data-hist]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ok = store.jumpToHistory(Number(btn.dataset.hist));
        store.bus.emit('toast', ok ? 'رجعت للخطوة دي' : 'مقدرتش أرجع للخطوة دي');
        window.__pixexls?.ui?.openSheet?.('history');
      });
    });
  };
  return { title: L('السجل', 'History'), html, bind };
}
