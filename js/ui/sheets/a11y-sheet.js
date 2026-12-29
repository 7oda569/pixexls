// Accessibility panel (req. 127): run the audit against the live UI and show what it found, with the
// exact elements — a number nobody can act on is not a report.
import { t, getLang } from '../../core/i18n.js';
import { auditAccessibility, accessibilityScore } from '../../engines/a11y-audit.js';

const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

export function a11ySheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const html = `
    <div class="group">
      <p class="small-note">${L(
        'التدقيق بيبص على الواجهة اللي قدامك دلوقتي: أزرار من غير اسم يقراه قارئ الشاشة، أهداف أصغر من ٤٤ بكسل، نص تباينه أقل من ٤٫٥، وحقول من غير تسمية.',
        'The audit looks at the interface in front of you now: buttons with no name for a screen reader, targets smaller than 44px, text under 4.5 contrast, and fields with no label.'
      )}</p>
      <div class="row">
        <button class="btn primary" id="a11y-run">${L('شغّل التدقيق', 'Run the audit')}</button>
        <span class="hint" id="a11y-score"></span>
      </div>
      <p class="small-note" id="a11y-scope"></p>
    </div>
    <div id="a11y-out"></div>`;

  const bind = (root) => {
    const out = root.querySelector('#a11y-out');
    const score = root.querySelector('#a11y-score');
    const render = (report) => {
      const c = report.counts;
      const pct = accessibilityScore(report);
      score.textContent = [
        `${L('النتيجة', 'Score')}: ${pct}/100 — ${L('مفيش مشاكل مانعة', 'no blocking problems')} · ${c.smallBetween} ${L('تحذير مقاس (مش بيأثر على الدرجة)', 'size warnings (do not affect the score)')}`,
        `${L('أزرار', 'buttons')} ${c.buttons}`,
        `${L('حقول', 'fields')} ${c.fields}`,
        `${L('من غير اسم', 'unnamed')} ${c.unnamedButtons}`,
        `${L('حقل بلا تسمية', 'unlabeled')} ${c.unlabeledFields}`,
        `${L('تحت ٢٤px', 'under 24px')} ${c.smallUnder24}`,
        `${L('تباين ضعيف', 'contrast')} ${c.lowContrast}`,
        `${L('مخفي/مستثنى', 'hidden/skipped')} ${c.hiddenSkipped}`
      ].join(' · ');
      // Say what was measured and what was left out, and why: a number the user cannot scope is a
      // number they cannot trust.
      const scope = root.querySelector('#a11y-scope');
      if (scope) {
        scope.textContent = L(
          `اتفحص: ${c.buttons} زرار ظاهر و${c.fields} حقل على الشاشة دلوقتي · مستثنى: ${c.hiddenSkipped} عنصر مخفي (مش ظاهر، مش بيتفحص) · قاعدة الحجم: ${c.targetRule}px للماوس و${c.touchRule}px للمس`,
          `Checked: ${c.buttons} visible buttons and ${c.fields} fields on screen now · Excluded: ${c.hiddenSkipped} hidden elements (not visible, not checked) · Size rule: ${c.targetRule}px with a mouse, ${c.touchRule}px for touch`
        );
      }
      const list = (title, rows) => rows.length
        ? `<div class="group"><h4>${title} (${rows.length})</h4><ul class="list-plain">${rows.slice(0, 12).map((r) => `<li><span class="small-note">${esc(r)}</span></li>`).join('')}</ul></div>`
        : '';
      out.innerHTML = [
        list(L('أزرار من غير اسم', 'Buttons with no name'), report.issues.unnamedButtons.map((b) => b.html)),
        list(L('أهداف تحت ٢٤ بكسل (لازم تتصلح)', 'Targets under 24px (must fix)'), report.issues.smallUnder24.map((s) => `${s.id} — ${s.w}×${s.h}`)),
        list(L('بين ٢٤ و٤٤ بكسل (مقبول للماوس، ضيّق للمس)', 'Between 24 and 44px (fine with a mouse, tight for touch)'), report.issues.smallBetween.slice(0, 20).map((s) => `${s.id} — ${s.w}×${s.h}`)),
        list(L('تباين ضعيف', 'Low contrast'), report.issues.lowContrast.map((x) => `${x.text} — ${x.ratio}:1 (${L('محتاج', 'needs')} ${x.need}:1)`)),
        list(L('حقول من غير تسمية', 'Fields with no label'), report.issues.unlabeledFields.map((f) => `${f.id}${f.type ? ' — ' + f.type : ''}`)),
        list(L('تسمية شكلها تسمية ومش تسمية (حرف أو رمز)', 'Labels that are a letter or a symbol'), report.issues.weakLabels.map((f) => `${f.id} — «${f.label}»`)),
        list(L('عناصر مخفية ما اتفحصتش', 'Hidden elements not checked'), report.issues.hiddenSkipped.slice(0, 12))
      ].join('') || `<p class="hint">${L('مفيش مشاكل في اللي اتفحص.', 'Nothing found in what was checked.')}</p>`;
    };
    root.querySelector('#a11y-run')?.addEventListener('click', () => {
      // Audit the app shell, not this panel: the panel itself is on screen while we measure.
      const shell = document.getElementById('app') || document.body;
      render(auditAccessibility(shell));
    });
  };

  return { title: t('a11yAudit'), html, bind };
}
