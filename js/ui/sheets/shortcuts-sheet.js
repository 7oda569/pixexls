// Keyboard shortcuts — only the keys the app actually listens for. If a shortcut
// is added or removed in app-ui.js, it has to change here too (e2e55 checks the
// list against real behaviour for the main ones).
import { t, getLang } from '../../core/i18n.js';

const MOD = 'Ctrl';

export function shortcutsSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const groups = [
    {
      title: L('الملف', 'File'),
      rows: [
        [`${MOD} + S`, L('حفظ المشروع', 'Save the project')],
        [`${MOD} + K`, L('كل الأوامر (Command Palette)', 'All commands (command palette)')]
      ]
    },
    {
      title: L('التراجع والتعديل', 'Undo and editing'),
      rows: [
        [`${MOD} + Z`, L('تراجع', 'Undo')],
        [`${MOD} + Y`, L('إعادة', 'Redo')],
        [`${MOD} + C`, L('نسخ التحديد', 'Copy the selection')],
        [`${MOD} + X`, L('قص التحديد', 'Cut the selection')],
        [`${MOD} + V`, L('لصق', 'Paste')]
      ]
    },
    {
      title: L('التحديد والطبقات', 'Selection and layers'),
      rows: [
        [`${MOD} + Shift + I`, L('عكس التحديد', 'Invert the selection')],
        [`${MOD} + J`, L('التحديد لطبقة جديدة', 'Selection to a new layer')],
        [`Shift + F`, L('تعبئة التحديد', 'Fill the selection')]
      ]
    },
    {
      title: L('الفرشاة', 'Brush'),
      rows: [
        ['[', L('تصغير الفرشاة', 'Smaller brush')],
        [']', L('تكبير الفرشاة', 'Bigger brush')]
      ]
    }
  ];
  const html = `
    <div class="group">
      <p class="small-note">${t('shortcutsHint')}</p>
    </div>
    ${groups.map((g) => `
      <div class="group">
        <h3>${g.title}</h3>
        <ul class="list-plain">
          ${g.rows.map(([key, what]) => `<li><span>${what}</span><span class="kbd">${key}</span></li>`).join('')}
        </ul>
      </div>`).join('')}`;
  return { title: t('shortcuts'), html, bind: () => {} };
}
