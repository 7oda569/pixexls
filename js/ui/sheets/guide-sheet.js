// Documentation center (req. 143/389): the user guide and the developer guide in one panel, both
// searchable, both built from the same data files the docs generator uses.
import { t, getLang } from '../../core/i18n.js';
import { GUIDE_SECTIONS, GUIDE_TOPICS, searchGuide } from '../../engines/user-guide.js';
import { DEV_SECTIONS, DEV_TOPICS, searchDevGuide } from '../../engines/dev-guide.js';
import { contextTopics } from '../../engines/context-help.js';

export function guideSheet(store, { openSheet = () => {}, setTool = () => {} } = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  let audience = 'user';   // 'user' | 'dev'
  let section = 'all';
  let query = '';

  const topics = () => (audience === 'dev' ? DEV_TOPICS : GUIDE_TOPICS);
  const sections = () => (audience === 'dev' ? DEV_SECTIONS : GUIDE_SECTIONS);
  const search = (q) => (audience === 'dev' ? searchDevGuide(q) : searchGuide(q, { lang: getLang() }));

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
    <div class="group" id="guide-now-wrap">
      <h3>${L('اللي يخصك دلوقتي', 'What applies to you right now')}</h3>
      <div class="row wrap" id="guide-now" style="gap:6px"></div>
      <div class="small-note" id="guide-now-why"></div>
    </div>
    <div class="group">
      <div class="row wrap" id="guide-audience">
        <button class="chip on" data-audience="user">${t('guideForUser')}</button>
        <button class="chip" data-audience="dev">${t('guideForDev')}</button>
      </div>
      <div class="row">
        <input type="search" id="guide-q" placeholder="${t('guideSearch')}" style="flex:1;min-width:160px">
        <span class="hint" id="guide-count"></span>
      </div>
      <div class="row wrap" id="guide-sections"></div>
    </div>
    <div class="group" id="guide-list"></div>`;

  const bind = (root) => {
    const list = root.querySelector('#guide-list');
    const count = root.querySelector('#guide-count');
    const sectionBar = root.querySelector('#guide-sections');

    const paintSections = () => {
      sectionBar.innerHTML = `<button class="chip ${section === 'all' ? 'on' : ''}" data-section="all">${t('guideAll')}</button>`
        + sections().map((s) => `<button class="chip ${section === s.id ? 'on' : ''}" data-section="${s.id}">${ar ? s.ar : s.en}</button>`).join('');
      sectionBar.querySelectorAll('[data-section]').forEach((b) => b.addEventListener('click', () => {
        section = b.dataset.section;
        paintSections();
        render();
      }));
    };

    const render = () => {
      const pool = section === 'all' ? topics() : topics().filter((tp) => tp.section === section);
      const found = query ? search(query).filter((tp) => pool.includes(tp)) : pool;
      count.textContent = t('guideCount').replace('{n}', String(found.length));
      list.innerHTML = found.length
        ? found.map(topicHtml).join('')
        : `<p class="hint">${t('guideEmpty')}</p>`;
      list.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => openSheet(b.dataset.open)));
      list.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
    };

    root.querySelector('#guide-q')?.addEventListener('input', (e) => { query = e.target.value; render(); });
    root.querySelectorAll('#guide-audience [data-audience]').forEach((b) => b.addEventListener('click', () => {
      audience = b.dataset.audience;
      section = 'all';
      root.querySelectorAll('#guide-audience [data-audience]').forEach((x) => x.classList.toggle('on', x === b));
      paintSections();
      render();
    }));
    // The four topics that fit the document as it is now, each with its reason, and a press that takes the
    // person straight to it. This is the difference between a help centre and a search box.
    const paintNow = () => {
      const box = root.querySelector('#guide-now');
      const why = root.querySelector('#guide-now-why');
      const wrap = root.querySelector('#guide-now-wrap');
      const picks = audience === 'dev' ? [] : contextTopics(store);
      if (!box || !wrap) return;
      if (!picks.length) { wrap.hidden = true; return; }
      wrap.hidden = false;
      box.innerHTML = picks.map((pk) => `<button class="chip" data-goto="${pk.id}" title="${escAttr(ar ? pk.ar : pk.en)}">${escAttr(ar ? pk.ar : pk.en)}</button>`).join('');
      if (why) why.textContent = L('مقترحة من اللي في التصميم دلوقتي، مش من قائمة ثابتة.', 'Suggested from what is in the document right now, not from a fixed list.');
      box.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => {
        section = 'all';
        query = '';
        const q = root.querySelector('#guide-q');
        if (q) q.value = '';
        paintSections();
        render();
        const el = root.querySelector(`[data-topic="${b.dataset.goto}"]`);
        if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('is-new'); setTimeout(() => el.classList.remove('is-new'), 1600); }
      }));
    };
    const escAttr = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    paintSections();
    render();
    paintNow();
  };

  return { title: t('docCenter'), html, bind };
}
