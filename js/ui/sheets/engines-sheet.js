// Specialist design engines (reqs 68–74): pick the kind of design, get its real spec applied to the
// document, and a measured audit of what breaks its rules.
import { getLang } from '../../core/i18n.js';
import { PROFILES, applyProfile, auditProfile, profileById } from '../../engines/design-profiles.js';

export function enginesSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  let selected = store.doc?.profile || 'document';

  const html = `
    <div class="group">
      <h3>${L('محركات التصميم', 'Design engines')}</h3>
      <p class="small-note">${L('كل محرك مقاسه وقواعده: مقاس الورق، الهامش الآمن، والبليد للمطبوع. «طبّق» بيغيّر مقاس المستند فعلًا، والفحص بيقيس اللي بيخرج عن الهامش أو بيبقى صغير — بالأرقام.', 'Each engine carries its size and rules: canvas, safe margin, and bleed for print. “Apply” really changes the document size, and the audit measures what leaves the margin or reads too small — with numbers.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px" id="de-list"></div>
      <div class="small-note" id="de-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group" id="de-body" hidden>
      <h3 id="de-title"></h3>
      <ul class="list-plain" id="de-spec"></ul>
      <ul class="list-plain" id="de-audit" style="margin-top:8px"></ul>
      <div class="row wrap" style="gap:6px;margin-top:10px">
        <button class="btn primary" id="de-apply">${L('طبّق مقاس المحرك', 'Apply the engine’s size')}</button>
        <button class="btn" id="de-check">${L('افحص القواعد', 'Check the rules')}</button>
      </div>
      <div class="small-note" id="de-result"></div>
    </div>`;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nm = (p) => (ar ? p.nameAr : p.nameEn);

  function render(root) {
    const host = root.querySelector('#de-list');
    if (host) {
      host.innerHTML = PROFILES.map((p) => `<button class="btn${selected === p.id ? ' primary' : ''}" data-de="${p.id}">${esc(nm(p))}</button>`).join('');
      host.querySelectorAll('[data-de]').forEach((b) => b.addEventListener('click', () => { selected = b.dataset.de; render(root); }));
    }
    const p = profileById(selected);
    const body = root.querySelector('#de-body');
    if (!p || !body) return;
    body.hidden = false;
    const title = root.querySelector('#de-title');
    if (title) title.textContent = `${nm(p)} · ${L('بند', 'req.')} ${p.req}`;
    const spec = root.querySelector('#de-spec');
    if (spec) {
      spec.innerHTML = [
        [L('المقاس', 'Size'), `<span dir="ltr">${p.width}×${p.height}px</span> · <span dir="ltr">${p.dpi}dpi</span>`],
        [L('الهامش الآمن', 'Safe margin'), `<span dir="ltr">${p.margins}px</span>`],
        [L('البليد', 'Bleed'), p.bleed ? `<span dir="ltr">${p.bleed}px</span>` : L('مفيش', 'none')],
        [L('المقاس الفعلي', 'Physical size'), `<span dir="ltr">${Math.round((p.width / p.dpi) * 25.4)}×${Math.round((p.height / p.dpi) * 25.4)}mm</span>`]
      ].map(([a, b]) => `<li><span>${esc(a)}</span><span class="small-note">${b}</span></li>`).join('') +
        `<li><span>${L('ليه كده', 'Why')}</span><span class="small-note">${esc(ar ? p.noteAr : p.noteEn)}</span></li>`;
    }
    const audit = auditProfile(store.doc, selected);
    const rows = root.querySelector('#de-audit');
    if (rows) {
      if (!audit.ok) rows.innerHTML = '';
      else {
        const items = [];
        items.push([L('المقاس مطابق', 'Size matches'), audit.sizeMatches ? L('أيوه', 'yes') : `<span dir="ltr">${store.doc.width}×${store.doc.height}</span> ${L('مش', 'not')} <span dir="ltr">${audit.profile.width}×${audit.profile.height}</span>`]);
        items.push([L('الهامش', 'Margin'), audit.marginsSet ? `<span dir="ltr">${audit.profile.margins}px</span>` : L('مش متظبط', 'not set')]);
        items.push([L('البليد', 'Bleed'), audit.bleedSet ? `<span dir="ltr">${audit.profile.bleed}px</span>` : L('مش متظبط', 'not set')]);
        items.push([L('طبقات جوّه الهامش', 'Layers inside the margin'), `<span dir="ltr">${audit.insideMargins}/${audit.artLayers}</span>`]);
        rows.innerHTML = items.map(([a, b]) => `<li><span>${esc(a)}</span><span class="small-note">${b}</span></li>`).join('') +
          audit.outside.map((o) => `<li><span>${esc(o.name)}</span><span class="small-note">${L('برّه الهامش بـ', 'outside the margin by')} <span dir="ltr">${o.over}px</span></span></li>`).join('') +
          audit.tiny.map((t) => `<li><span>${esc(t.name)}</span><span class="small-note">${L('نص صغير', 'small text')} <span dir="ltr">${t.size}px</span></span></li>`).join('');
        const state = root.querySelector('#de-state');
        if (state) state.textContent = L(`${audit.outside.length} طبقة برّه الهامش · ${audit.tiny.length} نص تحت ١٢px · ${audit.artLayers} طبقة.`, `${audit.outside.length} layers outside the margin · ${audit.tiny.length} text under 12px · ${audit.artLayers} layers.`);
      }
    }
  }

  function bind(root) {
    render(root);
    root.querySelector('#de-apply')?.addEventListener('click', () => {
      const res = applyProfile(store, selected);
      const out = root.querySelector('#de-result');
      if (!out) return;
      out.textContent = res.ok
        ? L(`المستند بقى ${res.after.width}×${res.after.height}px (كان ${res.before.width}×${res.before.height}) · هامش ${res.margins}px${res.bleed ? ` · بليد ${res.bleed}px` : ''}.`, `The document is now ${res.after.width}×${res.after.height}px (was ${res.before.width}×${res.before.height}) · margin ${res.margins}px${res.bleed ? ` · bleed ${res.bleed}px` : ''}.`)
        : L('مش قادر أطبّق المحرك ده.', 'Could not apply this engine.');
      render(root);
    });
    root.querySelector('#de-check')?.addEventListener('click', () => render(root));
  }

  return { title: L('محركات التصميم', 'Design engines'), html, bind };
}
