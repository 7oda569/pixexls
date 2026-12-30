// Decision history panel (req. 249): every committed step with what it actually changed, a place to
// write why, one press to bring that version back, and an export of the whole log.
import { getLang } from '../../core/i18n.js';
import { buildLog, loadNotes, setNote, noteKey, toMarkdown } from '../../engines/decision-log.js';

const AR = {
  start: 'البداية',
  'add-layer': 'إضافة طبقة', 'delete-layer': 'حذف طبقة', 'duplicate-layer': 'نسخ طبقة',
  'reorder-layer': 'ترتيب طبقات', 'layer-props': 'خصائص طبقة', 'layer-add': 'إضافة طبقة',
  'layer-delete': 'حذف طبقة', 'layer-move': 'تحريك طبقة', 'layer-opacity': 'شفافية',
  'layer-blend': 'بلند', 'layer-rename': 'تسمية', 'text-value': 'تعديل نص', 'text-size': 'مقاس نص',
  'text-color': 'لون نص', 'text-style': 'ستايل نص', 'text-fit': 'تظبيط النص للصندوق',
  'brush-stroke': 'ضربة فرشاة', 'shape-add': 'إضافة شكل', crop: 'قص', resize: 'تغيير مقاس',
  rotate: 'تدوير', mask: 'ماسك', filter: 'فلتر', undo: 'تراجع', 'pattern-insert': 'إدخال نمط',
  'doc-background': 'خلفية المستند', 'image-add': 'إضافة صورة', 'video-add': 'إضافة فيديو'
};
const EN = {
  start: 'Start', 'add-layer': 'Add layer', 'delete-layer': 'Delete layer', 'duplicate-layer': 'Duplicate layer',
  'reorder-layer': 'Reorder layers', 'layer-props': 'Layer properties', 'layer-add': 'Add layer',
  'layer-delete': 'Delete layer', 'layer-move': 'Move layer', 'layer-opacity': 'Opacity',
  'layer-blend': 'Blend', 'layer-rename': 'Rename', 'text-value': 'Edit text', 'text-size': 'Text size',
  'text-color': 'Text colour', 'text-style': 'Text style', 'text-fit': 'Fit text', 'brush-stroke': 'Brush stroke',
  'shape-add': 'Add shape', crop: 'Crop', resize: 'Resize', rotate: 'Rotate', mask: 'Mask', filter: 'Filter',
  undo: 'Undo', 'pattern-insert': 'Insert pattern', 'doc-background': 'Document background',
  'image-add': 'Add image', 'video-add': 'Add video'
};

const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function decisionsSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const LABELS = ar ? AR : EN;
  const name = (k) => LABELS[k] || k;

  const html = `
    <div class="group">
      <h3>${L('سجل القرارات', 'Decision history')}</h3>
      <p class="small-note">${L('كل خطوة اتعملت في التصميم: إيه اللي اتغير بالاسم، ومساحة تكتب فيها ليه عملتها. وزرار يرجّع النسخة دي. السجل ده هو نفسه سجل التراجع بتاعك — مش سجل منفصل بيحكي حاجة تانية.', 'Every step in the design: what changed by name, a place to write why, and a button that brings that version back. This is the same record as your undo stack, not a separate log that could say something else.')}</p>
      <div class="small-note" id="dc-state" role="status" aria-live="polite"></div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn" id="dc-export">${L('صدّر السجل (Markdown)', 'Export the log (Markdown)')}</button>
        <button class="btn" id="dc-newest">${L('آخر نسخة', 'Newest version')}</button>
      </div>
      <div class="small-note" id="dc-out"></div>
    </div>
    <div class="group"><div id="dc-list"></div></div>`;

  function rowHtml(e, notes) {
    const c = e.changes;
    const bits = [];
    if (c.added.length) bits.push(L(`زود ${c.added.length}: ${c.added.join('، ')}`, `added ${c.added.length}: ${c.added.join(', ')}`));
    if (c.removed.length) bits.push(L(`شال ${c.removed.length}: ${c.removed.join('، ')}`, `removed ${c.removed.length}: ${c.removed.join(', ')}`));
    if (c.changed.length) bits.push(L(`عدّل ${c.changed.length}: ${c.changed.join('، ')}`, `changed ${c.changed.length}: ${c.changed.join(', ')}`));
    if (!bits.length) bits.push(c.docChanged ? L('تغيير في إعدادات المستند', 'Document settings changed') : L('خطوة من غير تغيير ظاهر', 'A step with no visible change'));
    const when = e.time ? new Date(e.time).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
    const k = noteKey(e);
    return `
      <div class="group" data-dc-row="${e.index}" style="border:1px solid ${e.active ? 'var(--accent,#d9a441)' : 'var(--line)'};border-radius:12px;padding:10px;margin-bottom:8px">
        <div style="font-weight:600">${e.index + 1}. ${name(e.label)} ${e.active ? L('· اللي إنت واقف عليه', '· current') : ''}</div>
        <div class="small-note" style="margin:4px 0">${when} — ${esc(bits.join(' · '))}</div>
        <input class="input" type="text" data-dc-note="${e.index}" placeholder="${L('ليه عملت الخطوة دي؟', 'Why did you make this step?')}" value="${(notes[k] || '').replace(/"/g, '&quot;')}" style="width:100%;margin:6px 0" />
        <button class="btn" data-dc-jump="${e.index}" ${e.active ? 'disabled' : ''}>${L('رجّع النسخة دي', 'Restore this version')}</button>
      </div>`;
  }

  function render(root) {
    const list = root.querySelector('#dc-list');
    if (!list) return;
    const entries = buildLog(store);
    const notes = loadNotes();
    const shown = [...entries].reverse();
    list.innerHTML = shown.map((e) => rowHtml(e, notes)).join('');

    list.querySelectorAll('[data-dc-note]').forEach((inp) => {
      const idx = Number(inp.dataset.dcNote);
      const entry = entries[idx];
      inp.addEventListener('change', () => {
        const ok = setNote(noteKey(entry), inp.value);
        const out = root.querySelector('#dc-out');
        if (out) out.textContent = ok ? L('اتحفظت الملاحظة مع الخطوة دي.', 'The note is saved with this step.') : L('مش قادر أحفظ الملاحظة (الذاكرة المحلية مقفولة).', 'Could not save the note (local storage blocked).');
      });
    });
    list.querySelectorAll('[data-dc-jump]').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.dcJump);
        const ok = store.jumpToHistory(idx);
        const out = root.querySelector('#dc-out');
        if (out) out.textContent = ok ? L(`رجعت للنسخة ${idx + 1} — ${name(entries[idx].label)}.`, `Went back to version ${idx + 1} — ${name(entries[idx].label)}.`) : L('مش قادر أرجّع النسخة دي.', 'Could not restore that version.');
        render(root);
      });
    });
    const state = root.querySelector('#dc-state');
    if (state) state.textContent = L(`${entries.length} خطوة في السجل · أقدم خطوة: ${name(entries[0]?.label || 'start')} · السجل محسوب من سجل التراجع في الجلسة دي (٦٠ خطوة) — اللي يخرج منه يختفي، ومش محفوظ جوّه ملف المشروع.`, `${entries.length} steps · oldest: ${name(entries[0]?.label || 'start')} · read from this session's undo stack (60 steps) — older steps drop off, and it is not stored inside the project file.`);

    const exp = root.querySelector('#dc-export');
    if (exp) {
      exp.onclick = () => {
        const md = toMarkdown(entries, loadNotes(), LABELS);
        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'سجل-القرارات.md';
        document.body.appendChild(a);
        a.click();
        a.remove();
        const out = root.querySelector('#dc-out');
        if (out) out.textContent = L(`اتصدّر السجل: ${entries.length} خطوة في ملف Markdown.`, `Exported ${entries.length} steps as a Markdown file.`);
      };
    }
    const newest = root.querySelector('#dc-newest');
    if (newest) newest.onclick = () => { store.jumpToHistory(entries.length - 1); render(root); };
  }

  return { title: L('سجل القرارات', 'Decision history'), html, bind: (root) => render(root) };
}
