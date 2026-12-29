// Theme panel (req. 160): pick the editor's palette, see it applied immediately, and see the
// measured contrast of the screen you are looking at — not a table of colours chosen by hand.
import { getLang } from '../../core/i18n.js';
import { THEMES, currentTheme, setTheme, auditLiveSurface } from '../../engines/theme.js';

export function themeSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const active = currentTheme();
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
      <h3>${L('التباين المقاس على الشاشة', 'Contrast measured on the screen')}</h3>
      <p class="small-note">${L('القياس بيمشي على كل كلمة ظاهرة قدامك وكمان كل زرار وأيقونة ورموز ::before/::after (المحرر + اللوحة دي)، ويقيسها على اللون اللي هي مرسومة عليه فعلًا — ولو الخلفية تدرّج بياخد أسوأ درجة فيه. حد الكلام ٤٫٥:١ (WCAG AA) وحد الرموز والأزرار ٣:١ (non-text).', 'The check walks every visible word AND every control, icon and ::before/::after glyph on screen (the editor plus this panel), measuring each against the colour it is painted on — for a gradient, the worst stop. Text threshold 4.5:1 (WCAG AA), icons and controls 3:1 (non-text).')}</p>
      <div class="list-plain" id="th-audit">
        <li><span class="small-note">${L('بيتحسب…', 'Measuring…')}</span></li>
      </div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn" id="th-rerun">${L('قيس الشاشة تاني', 'Measure the screen again')}</button>
      </div>
      <div class="small-note" id="th-verdict" role="status" aria-live="polite"></div>
    </div>`;

  function renderAudit(root) {
    const host = root.querySelector('#th-audit');
    const verdict = root.querySelector('#th-verdict');
    if (!host) return;
    let rows = [];
    try {
      rows = auditLiveSurface({ root: document });
    } catch (err) {
      host.innerHTML = `<li><span class="small-note">${L('مش قادر أقيس الشاشة دلوقتي.', 'Could not measure the screen right now.')}</span></li>`;
      return;
    }
    host.innerHTML = rows.map((r) => {
      const worst = (r.below.length ? r.below : r.worst).slice(0, 3)
        .map((w) => `<span class="small-note">${w.label} — ${w.ratio}:1</span>`)
        .join('');
      const mark = r.pass ? '✓' : '✗';
      const iconWorst = (r.icons?.below?.length ? r.icons.below : r.icons?.worst || []).slice(0, 3)
        .map((w) => `<span class="small-note">${w.label} — ${w.ratio}:1</span>`)
        .join('');
      return `<li style="display:block">
        <div class="row" style="gap:8px;align-items:baseline">
          <span style="flex:1">${ar ? r.ar : r.en}</span>
          <span class="small-note" style="white-space:nowrap">${L('أقل كلمة', 'weakest word')}: <strong>${r.min === null ? '—' : r.min + ':1'}</strong> · ${L('تحت ٤٫٥', 'under 4.5')}: <strong>${r.below.length}</strong></span>
          <span class="small-note" style="white-space:nowrap">${L('أقل رمز', 'weakest icon')}: <strong>${r.icons?.min === null || r.icons?.min === undefined ? '—' : r.icons.min + ':1'}</strong> · ${L('تحت ٣', 'under 3')}: <strong>${r.icons?.below?.length ?? 0}</strong> ${mark}</span>
        </div>
        ${worst ? `<div class="row wrap" style="gap:8px;margin-top:4px">${worst}</div>` : ''}
        ${iconWorst ? `<div class="row wrap" style="gap:8px;margin-top:2px">${iconWorst}</div>` : ''}
      </li>`;
    }).join('');
    const now = rows.find((r) => r.id === currentTheme());
    if (verdict) {
      if (!now) verdict.textContent = '';
      else if (now.pass) verdict.textContent = L(`الثيم الحالي نضيف: ${now.measured} كلمة و${now.icons.measured} رمز ظاهرين، أقلهم ${now.min}:1 و${now.icons.min}:1.`, `Current theme is clean: ${now.measured} words and ${now.icons.measured} icons on screen, weakest ${now.min}:1 and ${now.icons.min}:1.`);
      else verdict.textContent = L(`الثيم الحالي فيه ${now.below.length} كلمة تحت ٤٫٥:١ و${now.icons.below.length} رمز تحت ٣:١ — أقلهم ${now.min}:1 و${now.icons.min}:1.`, `Current theme has ${now.below.length} words under 4.5:1 and ${now.icons.below.length} icons under 3:1 — weakest ${now.min}:1 and ${now.icons.min}:1.`);
    }
  }

  function bind(root) {
    const state = root.querySelector('#th-state');
    root.querySelectorAll('[data-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = setTheme(btn.dataset.theme);
        root.querySelectorAll('[data-theme]').forEach((b) => b.classList.toggle('on', b.dataset.theme === id));
        if (state) state.textContent = L('اتغيّر — بيتحفظ لوحده.', 'Changed — saved automatically.');
        renderAudit(root);
      });
    });
    root.querySelector('#th-rerun')?.addEventListener('click', () => renderAudit(root));
    // Measured after the panel is painted: the panel itself is part of what the person is reading.
    requestAnimationFrame(() => renderAudit(root));
  }
  return { title: L('ثيمات الواجهة', 'Editor themes'), html, bind };
}
