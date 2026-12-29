// User guide panel (req. 389): searchable, grouped, and every action button opens a real panel.
import { t, getLang } from '../../core/i18n.js';
import { GUIDE_SECTIONS, GUIDE_TOPICS, searchGuide } from '../../engines/user-guide.js';

export function guideSheet(store, { openSheet = () => {}, setTool = () => {} } = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  let section = 'all';
  let query = '';

  const topicHtml = (tp) => {
    const steps = (ar ? tp.arSteps : tp.enSteps) || [];
    const action = tp.opens
      ? `<button class="chip" data-open="${tp.opens}">${t('guideOpen')}</button>`
      : tp.tool
        ? `<button class="chip" data-tool="${tp.tool}">${t('guideUse')}</button>`
        : '';
    return `<div class="guide-topic" data-topic="${tp.id}">
      <h4>${ar ? tp.ar : tp.en}</h4>
      <ol>${steps.map((s) => `<li>${s}</li>`).join('')}</ol>
      ${action}
    </div>`;
  };

  const html = `
    <div class="group">
      <div class="row">
        <input type="search" id="guide-q" placeholder="${t('guideSearch')}" style="flex:1;min-width:160px">
        <span class="hint" id="guide-count"></span>
      </div>
      <div class="row wrap" id="guide-sections">
        <button class="chip on" data-section="all">${t('guideAll')}</button>
        ${GUIDE_SECTIONS.map((s) => `<button class="chip" data-section="${s.id}">${ar ? s.ar : s.en}</button>`).join('')}
      </div>
    </div>
    <div class="group" id="guide-list"></div>`;

  const bind = (root) => {
    const list = root.querySelector('#guide-list');
    const count = root.querySelector('#guide-count');
    const render = () => {
      const pool = section === 'all' ? GUIDE_TOPICS : GUIDE_TOPICS.filter((tp) => tp.section === section);
      const found = query ? searchGuide(query, { lang: getLang() }).filter((tp) => pool.includes(tp)) : pool;
      count.textContent = t('guideCount').replace('{n}', String(found.length));
      list.innerHTML = found.length
        ? found.map(topicHtml).join('')
        : `<p class="hint">${t('guideEmpty')}</p>`;
      list.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => openSheet(b.dataset.open)));
      list.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
    };
    root.querySelector('#guide-q')?.addEventListener('input', (e) => { query = e.target.value; render(); });
    root.querySelectorAll('#guide-sections [data-section]').forEach((b) => b.addEventListener('click', () => {
      section = b.dataset.section;
      root.querySelectorAll('#guide-sections [data-section]').forEach((x) => x.classList.toggle('on', x === b));
      render();
    }));
    render();
  };

  return { title: t('userGuide'), html, bind };
}
