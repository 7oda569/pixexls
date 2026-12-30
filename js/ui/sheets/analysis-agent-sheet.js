// Analysis agent panel (req. 44): the design's own numbers, then a verdict in words. The verdict says
// where it came from — a model or the local measurement — and lists anything the model claimed with a
// number that is not in the brief, instead of quietly keeping it.
import { getLang } from '../../core/i18n.js';
import { analyseDesign } from '../../engines/analysis-agent.js';

export function analysisAgentSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  const html = `
    <div class="group">
      <h3>${L('وكيل التحليل', 'Analysis agent')}</h3>
      <p class="small-note">${L('بيقرا تصميمك بالأرقام اللي البرنامج بيقيسها، وبعدين يقول إيه اللي شغال وإيه اللي لأ وإزاي يتحسّن. أي رقم يقوله الموديل ولازم يكون من القياسات — واللي مش منها بيتشال ويتقال.', 'It reads your design from the numbers this program measures, then says what works, what does not and how to improve it. Any number the model uses has to come from the measurements — anything else is dropped and shown as dropped.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="aa-run">${L('حلّل تصميمي', 'Analyse my design')}</button>
      </div>
      <div class="small-note" id="aa-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${L('القياسات اللي اتقرت', 'The numbers it read')}</h3>
      <div id="aa-facts"></div>
    </div>
    <div class="group">
      <h3>${L('الحكم', 'The verdict')}</h3>
      <div id="aa-verdict"></div>
    </div>
    <div class="group" id="aa-dropbox" hidden>
      <h3>${L('كلام اتشال', 'Claims dropped')}</h3>
      <div class="small-note">${L('جُمل قالها الموديل وفيها أرقام مش من قياسات تصميمك — مش هتتحسب.', 'Sentences the model wrote with numbers that are not from your measurements — not counted.')}</div>
      <div id="aa-dropped"></div>
    </div>`;

  const bind = (root) => {
    const state = root.querySelector('#aa-state');
    const facts = root.querySelector('#aa-facts');
    const verdict = root.querySelector('#aa-verdict');
    const dropbox = root.querySelector('#aa-dropbox');
    const dropped = root.querySelector('#aa-dropped');

    const paint = (res) => {
      if (facts) {
        facts.innerHTML = (res.facts || []).length
          ? res.facts.map((f) => `<div class="row" style="gap:8px;padding:3px 0" data-aa-fact="${esc(f.key)}">
              <span class="small-note" style="flex:1">${esc(f.label)}</span>
              <b dir="ltr">${esc(f.value)}${esc(f.unit)}</b>
            </div>`).join('')
          : `<p class="small-note">${L('مفيش حاجة تتقاس لسه.', 'Nothing to measure yet.')}</p>`;
      }
      if (verdict) {
        const block = (title, cls, list) => list.length ? `<div style="margin-top:8px">
            <div class="small-note" style="font-weight:700">${title}</div>
            ${list.map((x) => `<div class="row" style="gap:8px;padding:3px 0" data-aa-item="${esc(cls)}"><span style="flex:1">${esc(x.text)}</span></div>`).join('')}
          </div>` : '';
        verdict.innerHTML = block(L('شغال', 'Working'), 'works', res.works || [])
          + block(L('مشكلة', 'Problem'), 'problem', res.problems || [])
          + block(L('تحسين', 'Improve'), 'fix', res.fixes || [])
          + block(L('ملاحظة', 'Note'), 'note', res.notes || []);
        if (!res.works.length && !res.problems.length) verdict.innerHTML = `<p class="small-note">${L('مفيش حكم لسه.', 'No verdict yet.')}</p>`;
      }
      if (dropbox) {
        const d = res.dropped || [];
        dropbox.hidden = d.length === 0;
        if (dropped) dropped.innerHTML = d.map((x) => `<div class="small-note note-bad" style="padding:3px 0" data-aa-dropped="${esc(x.why)}">${esc(x.line)}${x.numbers ? ` · ${esc(x.numbers.join(', '))}` : ''}</div>`).join('');
      }
    };

    root.querySelector('#aa-run')?.addEventListener('click', async () => {
      if (state) state.textContent = L('بيقرا ويحسب…', 'Reading and measuring…');
      const res = await analyseDesign(store);
      if (!res.ok) {
        if (state) state.textContent = res.reason === 'nothing-to-measure'
          ? L('مفيش حاجة تتقاس — ضيف طبقة أو صورة الأول.', 'Nothing to measure — add a layer or an image first.')
          : L('مقدرتش أحلل.', 'Could not analyse.');
        paint({ facts: [] });
        return;
      }
      paint(res);
      if (state) {
        const from = res.source === 'model'
          ? `${L('الحكم من', 'Verdict from')} ${res.provenance}`
          : L('الحكم من القياس المحلي (الموديل مش متاح دلوقتي) — مش تخمين.', 'Verdict from the local measurement (no model available right now) — not a guess.');
        state.textContent = `${from} · ${L('اتحسب', 'checked')} ${res.keptCount ?? 0} ${L('سطر', 'lines')}`;
        state.dataset.source = res.source;
      }
    });

    // The numbers are read on open, so the panel shows the design as it is before any press.
    const b = analyseDesign ? null : null;
    import('../../engines/analysis-agent.js').then((m) => {
      const brief = m.brief(store);
      if (brief.ok) {
        paint({ facts: brief.facts });
        if (state) state.textContent = L(`${brief.facts.length} قياس مقروء من تصميمك.`, `${brief.facts.length} numbers read from your design.`);
      }
    }).catch(() => {});
    void b;
  };

  return { title: L('وكيل التحليل', 'Analysis agent'), html, bind };
}
