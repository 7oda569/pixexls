// Orchestrator panel (req. 81): pick a goal, see the exact steps it will run, then run them one by
// one with each step's own outcome. The steps are real capabilities (analysis, prompt rules, free
// image generation, the review gate); a step that fails stops the run and says why.
import { t, getLang } from '../../core/i18n.js';
import { GOALS, plan, run } from '../../engines/orchestrator.js';

const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
export function orchestratorSheet(store, { openSheet = null } = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const goal = GOALS[0];
  const steps = plan(goal.id, { lang: ar ? 'ar' : 'en' });

  const html = `
    <div class="group">
      <h3>${L('الهدف', 'The goal')}</h3>
      <div class="row wrap" style="gap:6px" id="orc-goals">
        ${GOALS.map((g) => `<button class="chip ${g.id === goal.id ? 'on' : ''}" data-goal="${g.id}">${ar ? g.ar : g.en}</button>`).join('')}
      </div>
      <p class="small-note" id="orc-hint">${ar ? goal.hint.ar : goal.hint.en}</p>
    </div>
    <div class="group">
      <h3>${L('الخطة', 'The plan')}</h3>
      <div class="list-plain" id="orc-steps">
        ${steps.map((s) => `<li data-step="${s.id}"><span>${s.index + 1}. ${s.label}</span><span class="small-note" data-state="${s.id}">${L('مستني', 'waiting')}</span></li>`).join('')}
      </div>
      <p class="small-note">${L('كل خطوة بتقول نتيجتها. أول خطوة تفشل بتوقف الشغل — مفيش «خلص» على شغل ما حصلش. وأي تغيير في التصميم بيروح لبوابة المراجعة مش بيتطبّق لوحده.', 'Every step reports its own outcome. The first failure stops the run — no "done" for work that did not happen. Anything that would change the design goes to the review gate, never applied by itself.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="orc-run">${L('شغّل الخطة', 'Run the plan')}</button>
        <button class="btn" id="orc-stop" disabled>${L('وقّف', 'Stop')}</button>
      </div>
      <div class="small-note" id="orc-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group" id="orc-out-group" hidden>
      <h3>${L('النتايج', 'Results')}</h3>
      <div class="small-note" id="orc-out" style="white-space:pre-wrap"></div>
    </div>`;

  function bind(root) {
    let chosen = goal.id;
    let stopped = false;
    const state = root.querySelector('#orc-state');
    const outGroup = root.querySelector('#orc-out-group');
    const out = root.querySelector('#orc-out');
    const runBtn = root.querySelector('#orc-run');
    const stopBtn = root.querySelector('#orc-stop');

    const paintSteps = (id, label) => {
      root.querySelectorAll('[data-step]').forEach((li) => {
        const cell = li.querySelector(`[data-state="${li.dataset.step}"]`);
        if (!cell) return;
        if (li.dataset.step === id) cell.textContent = label;
      });
    };
    const resetSteps = () => {
      root.querySelectorAll('[data-step]').forEach((li) => {
        const cell = li.querySelector(`[data-state="${li.dataset.step}"]`);
        if (cell) cell.textContent = L('مستني', 'waiting');
      });
    };

    root.querySelectorAll('[data-goal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        chosen = btn.dataset.goal;
        root.querySelectorAll('[data-goal]').forEach((b) => b.classList.toggle('on', b === btn));
        const g = GOALS.find((x) => x.id === chosen);
        const hint = root.querySelector('#orc-hint');
        if (hint && g) hint.textContent = ar ? g.hint.ar : g.hint.en;
        const list = root.querySelector('#orc-steps');
        if (list) {
          list.innerHTML = plan(chosen, { lang: ar ? 'ar' : 'en' })
            .map((s) => `<li data-step="${s.id}"><span>${s.index + 1}. ${s.label}</span><span class="small-note" data-state="${s.id}">${L('مستني', 'waiting')}</span></li>`)
            .join('');
        }
        if (state) state.textContent = '';
        if (outGroup) outGroup.hidden = true;
      });
    });

    runBtn?.addEventListener('click', async () => {
      if (runBtn.disabled) return;
      runBtn.disabled = true;
      stopBtn.disabled = false;
      stopped = false;
      resetSteps();
      if (state) state.textContent = L('بيشتغل…', 'Running…');
      const notes = [];
      const res = await run(chosen, { store }, {
        lang: ar ? 'ar' : 'en',
        onStep: ({ id, state: st, outcome }) => {
          if (stopped) return;
          if (st === 'running') paintSteps(id, L('بيشتغل…', 'running…'));
          if (st === 'done') paintSteps(id, L('تم', 'done'));
          if (st === 'skipped') paintSteps(id, L('اتخطّى', 'skipped'));
          if (st === 'failed') paintSteps(id, L('فشل', 'failed'));
          if (outcome?.note) notes.push(`• ${outcome.note}`);
          if (out) out.textContent = notes.join('\n');
        }
      });
      if (outGroup) outGroup.hidden = false;
      if (out) out.textContent = notes.join('\n') || L('مفيش نتايج', 'No results');
      if (state) {
        state.textContent = stopped
          ? L('اتوقّف — اللي خلص قبل الوقفة محفوظ.', 'Stopped — what finished before the stop is kept.')
          : res.ok
            ? L('الخطة خلصت — كل خطوة قالت نتيجتها فوق.', 'The plan finished — every step reported above.')
            : L('الخطة وقفت عند خطوة فشلت — شوف السبب فوق.', 'The plan stopped at a failed step — the reason is above.');
      }
      runBtn.disabled = false;
      stopBtn.disabled = true;
      // Anything staged (a fix proposal) belongs to the review gate, not to this panel.
      if (store.hasStagedEdits && openSheet) {
        state.textContent += ' ' + L('فيه اقتراح مستني في بوابة المراجعة.', 'A proposal is waiting in the review gate.');
      }
    });

    stopBtn?.addEventListener('click', () => {
      stopped = true;
      stopBtn.disabled = true;
      if (state) state.textContent = L('بيوقف بعد الخطوة الحالية…', 'Stopping after the current step…');
    });
  }

  return { title: t('orchestratorTitle') || L('منسّق الخطوات', 'Step orchestrator'), html, bind };
}
