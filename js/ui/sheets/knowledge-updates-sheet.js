// Knowledge base updates panel (req. 413): what is behind, and the one press that catches it up.
import { getLang } from '../../core/i18n.js';
import { VERSION } from '../../core/status.js';
import { checkAll, CHECK } from '../../engines/knowledge-updates.js';
import { record, list as listKnowledge } from '../../engines/knowledge-versions.js';

export function knowledgeUpdatesSheet(store, deps = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  const open = deps.openSheet || (() => {});

  const html = `
    <div class="group">
      <h3>${L('تحديثات قاعدة المعرفة', 'Knowledge base updates')}</h3>
      <p class="small-note">${L('المعرفة المكتوبة بتبوظ في صمت: التصميم يتغيّر والنسخة المسجّلة ما تتغيّرش، أو المستندات تفضل بتوصف نسخة قديمة. الفحص ده بيقول إيه اللي ورا، والزرار بيجيب اللي يتجاب.', 'Written knowledge goes stale in silence: the design changes and the recorded version does not, or the documents keep describing an older program. This check says what is behind, and the button catches up what can be caught up.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="ku-check">${L('افحص', 'Check')}</button>
        <button class="btn" id="ku-record">${L('سجّل نسخة معرفة من الوضع الحالي', 'Record a knowledge version now')}</button>
      </div>
      <div class="small-note" id="ku-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group"><div id="ku-list"></div></div>`;

  const bind = (root) => {
    const state = root.querySelector('#ku-state');
    const list = root.querySelector('#ku-list');

    const paint = async () => {
      if (state) state.textContent = L('بيفحص…', 'Checking…');
      const { items, stale } = await checkAll(store, { version: VERSION });
      if (state) {
        state.textContent = stale
          ? L(`${stale} حاجة ورا — النسخة الحالية ${VERSION}.`, `${stale} behind — running ${VERSION}.`)
          : L(`كله محدّث على ${VERSION}.`, `Everything is current on ${VERSION}.`);
      }
      if (!list) return;
      list.innerHTML = items.map((it) => `
        <div class="row wrap" data-ku-row="${esc(it.id)}" style="gap:8px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--line)">
          <b style="min-width:120px">${esc(ar ? CHECK[it.id].ar : CHECK[it.id].en)}</b>
          <span class="badge ${it.ok ? 'ok' : 'wip'}">${it.ok ? L('محدّث', 'current') : L('ورا', 'behind')}</span>
          <span class="small-note" style="flex:1;min-width:0">${esc(it.detail || '')}</span>
          ${it.id === 'docs' ? `<button class="chip" data-ku-open="docsHub">${L('افتح المستندات', 'Open the documents')}</button>` : ''}
        </div>`).join('');
      list.querySelectorAll('[data-ku-open]').forEach((b) => b.addEventListener('click', () => open(b.dataset.kuOpen)));
    };

    root.querySelector('#ku-check')?.addEventListener('click', paint);
    root.querySelector('#ku-record')?.addEventListener('click', () => {
      const res = record(store, `تحديث من ${new Date().toLocaleString(ar ? 'ar-EG' : 'en-GB')}`);
      if (state) {
        state.textContent = res.ok
          ? L(`اتسجلت نسخة معرفة (${listKnowledge().length} في المجموع).`, `Knowledge version recorded (${listKnowledge().length} in total).`)
          : res.reason === 'unchanged' ? L('مفيش تغيير عن آخر نسخة — مفيش حاجة تتسجل.', 'No change since the last version — nothing to record.')
          : L('مقدرتش أسجّل النسخة.', 'Could not record the version.');
      }
      paint();
    });

    paint();
  };

  return { title: L('تحديثات قاعدة المعرفة', 'Knowledge base updates'), html, bind };
}
