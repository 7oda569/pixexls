// Review — the one place a proposal waits for a person. An AI suggestion (or any staged edit) is
// shown row by row with the exact numbers, each row can be left out, and nothing touches the
// document until "apply". This is the surface that makes human-in-the-loop real rather than a label.
import { t, getLang } from '../../core/i18n.js';
import { describeRow } from '../../engines/edit-engine.js';
import { logDecision, proposalRisk } from '../../engines/approvals.js';

// The panel is rebuilt after apply or decline, so the outcome is kept here: a message that
// disappears the instant it is written is worse than no message at all.
let lastOutcome = '';

export function reviewSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const staged = store.edits && store.edits.staged;
  const rows = store.stagedEditRows ? store.stagedEditRows() : [];

  if (!staged || !rows.length) {
    return {
      title: L('مراجعة الاقتراحات', 'Review proposals'),
      html: `<div class="group">
        <p class="small-note">${L('مفيش اقتراح مستني. أي اقتراح من المساعد أو التحليل بيقف هنا الأول، ومابيتغيّرش في التصميم غير لما توافق.', 'Nothing is waiting. A suggestion from the analyst or the analysis lands here first, and the design does not change until you approve it.')}</p>
        <p class="small-note">${L('عايز تجرّب؟ القائمة → AI → «المساعد (أوامر)» → «حسّن المحاذاة».', 'To see it: Menu → AI → "Assistant (commands)" → "Improve alignment".')}</p>
        ${lastOutcome ? `<p class="small-note" id="rv-last" role="status" aria-live="polite">${lastOutcome}</p>` : ''}
      </div>`,
      bind: () => {}
    };
  }

  const included = rows.filter((r) => r.include).length;
  const html = `
    <div class="group">
      <h3>${L('الاقتراح', 'The proposal')}</h3>
      <p style="margin:0"><strong>${staged.title}</strong></p>
      ${staged.why ? `<p class="small-note">${staged.why}</p>` : ''}
      ${typeof staged.confidence === 'number' ? `<p class="small-note">${L('ثقة الاقتراح', 'Confidence')}: ${Math.round(staged.confidence * 100)}%</p>` : ''}
      <p class="small-note">${L('المستند زي ما هو لحد ما تدوس «طبّق المحدد». شيل علامة أي صف مش عايزه.', 'The document is unchanged until you press "Apply selected". Clear the tick on any row you do not want.')}</p>
    </div>
    <div class="group">
      <h3>${L('الصفوف', 'Rows')} · <span id="rv-count">${included}/${rows.length}</span></h3>
      <div id="rv-rows">
        ${rows.map((r, i) => `
          <label class="row" style="gap:8px;align-items:flex-start;padding:6px 0;border-bottom:1px solid var(--line)">
            <input type="checkbox" data-row="${i}" ${r.include ? 'checked' : ''} style="margin-top:3px">
            <span style="flex:1;min-width:0">
              <span style="display:block;font-size:12px">${r.name}</span>
              <span class="small-note" style="display:block;direction:ltr;text-align:start">${describeRow(r)}</span>
            </span>
          </label>`).join('')}
      </div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="rv-apply">${L('طبّق المحدد', 'Apply selected')}</button>
        <button class="btn" id="rv-decline">${L('ارفض الكل', 'Decline all')}</button>
      </div>
      <div class="small-note" id="rv-state" role="status" aria-live="polite">${lastOutcome}</div>
    </div>`;

  function bind(root) {
    const state = root.querySelector('#rv-state');
    const count = root.querySelector('#rv-count');
    root.querySelectorAll('[data-row]').forEach((box) => {
      box.addEventListener('change', () => {
        store.setStagedIncluded(Number(box.dataset.row), box.checked);
        const n = root.querySelectorAll('[data-row]:checked').length;
        if (count) count.textContent = `${n}/${root.querySelectorAll('[data-row]').length}`;
        if (state) state.textContent = '';
      });
    });
    root.querySelector('#rv-apply')?.addEventListener('click', () => {
      const out = store.applyStagedEdits();
      // The record of the decision outlives the panel: it is what makes "the assistant changed X"
      // answerable later, with the row count and the time.
      logDecision({
        title: staged.title,
        risk: proposalRisk({ kind: staged.kind, changes: rows.map((r) => ({ after: r.after })) }),
        rows: out.ok ? out.applied : 0,
        decision: out.ok ? 'applied' : 'declined',
        note: out.reason || ''
      });
      if (state) {
        lastOutcome = out.ok
          ? L(`اتطبّق على ${out.applied} طبقة — خطوة واحدة في التاريخ، والـUndo شغال.`, `Applied to ${out.applied} layer(s) — one history step, undoable.`)
          : out.reason === 'nothingIncluded'
            ? L('مفيش صف محدد — علّم على صف واحد على الأقل.', 'No row is selected — tick at least one.')
            : L('مفيش حاجة اتطبّقت.', 'Nothing was applied.');
        state.textContent = lastOutcome;
      }
      root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
    });
    root.querySelector('#rv-decline')?.addEventListener('click', () => {
      lastOutcome = L('اترفض — التصميم زي ما هو.', 'Declined — the design is unchanged.');
      logDecision({ title: staged.title, risk: proposalRisk({ kind: staged.kind, changes: rows.map((r) => ({ after: r.after })) }), rows: rows.length, decision: 'declined' });
      store.clearStagedEdits();
      root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
    });
  }
  return { title: t('reviewTitle') || L('مراجعة الاقتراحات', 'Review proposals'), html, bind };
}
