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
    </div>
    <div id="a11y-out"></div>`;

  const bind = (root) => {
    const out = root.querySelector('#a11y-out');
    const score = root.querySelector('#a11y-score');
    const render = (report) => {
      const c = report.counts;
      const pct = accessibilityScore(report);
      score.textContent = `${L('النتيجة', 'Score')}: ${pct}/100 · ${L('أزرار', 'buttons')} ${c.buttons} · ${L('من غير اسم', 'unnamed')} ${c.unnamedButtons} · ${L('هدف صغير', 'small')} ${c.smallTargets} · ${L('تباين ضعيف', 'contrast')} ${c.lowContrast} · ${L('حقل بلا تسمية', 'unlabeled')} ${c.unlabeledFields}`;
      const list = (title, rows) => rows.length
        ? `<div class="group"><h4>${title} (${rows.length})</h4><ul class="list-plain">${rows.slice(0, 12).map((r) => `<li><span class="small-note">${esc(r)}</span></li>`).join('')}</ul></div>`
        : '';
      out.innerHTML = [
        list(L('أزرار من غير اسم', 'Buttons with no name'), report.issues.unnamedButtons.map((b) => b.html)),
        list(L('أهداف أصغر من ٤٤ بكسل', 'Targets under 44px'), report.issues.smallTargets.map((s) => `${s.id} — ${s.w}×${s.h}`)),
        list(L('تباين ضعيف', 'Low contrast'), report.issues.lowContrast.map((x) => `${x.text} — ${x.ratio}:1 (${L('محتاج', 'needs')} ${x.need}:1)`)),
        list(L('حقول من غير تسمية', 'Fields with no label'), report.issues.unlabeledFields.map((f) => f.id))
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
