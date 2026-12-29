// Theme panel (req. 160): pick the editor's palette, see it applied immediately, and see the measured
// contrast for every theme so "readable" is a number on screen, not a claim.
import { getLang } from '../../core/i18n.js';
import { THEMES, currentTheme, setTheme, auditThemes } from '../../engines/theme.js';

export function themeSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const active = currentTheme();
  const audit = auditThemes();
  const html = `
    <div class="group">
      <h3>${L('شكل الواجهة', 'Editor theme')}</h3>
      <p class="small-note">${L('ده شكل البرنامج مش التصميم — التصميم بيتصدّر زي ما هو. الاختيار بيتحفظ على جهازك.', 'This is the app’s look, not your design — the design exports exactly as it is. The choice is saved on your device.')}</p>
      <div class="row wrap" style="gap:8px;margin-top:8px">
        ${THEMES.map((t) => `
          <button class="chip ${t.id === active ? 'on' : ''}" data-theme="${t.id}" style="display:flex;align-items:center;gap:6px">
            <span style="display:inline-flex;gap:2px">
              <span style="width:12px;height:12px;border-radius:3px;background:${t.vars['--panel']};border:1px solid ${t.vars['--line']}"></span>
              <span style="width:12px;height:12px;border-radius:3px;background:${t.vars['--accent']}"></span>
            </span>
            ${ar ? t.ar : t.en}
          </button>`).join('')}
      </div>
      <div class="small-note" id="th-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${L('التباين المقاس', 'Measured contrast')}</h3>
      <p class="small-note">${L('كل ثيم بيتقاس قبل ما يظهر: النص على اللوحة، والنص الباهت على اللوحة، والنص على الخلفية — لازم ٤٫٥:١ على الأقل.', 'Every theme is measured before it ships: text on panel, muted text on panel, and text on background — 4.5:1 minimum.')}</p>
      <div class="list-plain">
        ${audit.map((a) => `<li><span>${ar ? a.ar : a.en}</span><span class="small-note">${a.textOnPanel}:1 · ${a.mutedOnPanel}:1 · ${a.textOnBg}:1 ${a.pass ? '✓' : '✗'}</span></li>`).join('')}
      </div>
    </div>`;

  function bind(root) {
    const state = root.querySelector('#th-state');
    root.querySelectorAll('[data-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = setTheme(btn.dataset.theme);
        root.querySelectorAll('[data-theme]').forEach((b) => b.classList.toggle('on', b.dataset.theme === id));
        if (state) state.textContent = L('اتغيّر — بيتحفظ لوحده.', 'Changed — saved automatically.');
      });
    });
  }
  return { title: L('ثيمات الواجهة', 'Editor themes'), html, bind };
}
