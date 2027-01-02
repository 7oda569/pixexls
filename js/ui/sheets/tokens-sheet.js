// Design tokens panel (req. 54): the design's measured numbers as tokens, with buttons that apply
// them back to the layers and export them as CSS or design-tokens JSON.
import { getLang } from '../../core/i18n.js';
import { extractTokens, saveTokens, applySpacing, applyType, tokensToCss, tokensToJson } from '../../engines/design-tokens.js';
import { addSwatch } from '../../engines/palette.js';

export function tokensSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  let tokens = store.doc?.tokens || null;

  const html = `
    <div class="group">
      <h3>${L('توكنز التصميم', 'Design tokens')}</h3>
      <p class="small-note">${L('الأرقام دي مقاسة من التصميم نفسه: ألوانه الفعلية، مقاسات النص، المسافات بين الطبقات، وأنصاف أقطار الأشكال. مش شبكة جاهزة — شبكة تصميمك.', 'These numbers are measured from this design: its actual colours, text sizes, the gaps between layers, and shape radii. Not a stock grid — your design’s own.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="tk-build">${L('استخرج التوكنز', 'Extract the tokens')}</button>
        <button class="btn" id="tk-css">${L('انسخ CSS', 'Copy CSS')}</button>
        <button class="btn" id="tk-json">${L('نزّل JSON', 'Download JSON')}</button>
      </div>
      <div class="small-note" id="tk-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group" id="tk-body" hidden>
      <div id="tk-sections"></div>
      <div class="row wrap" style="gap:6px;margin-top:10px">
        <button class="btn primary" id="tk-apply-space"></button>
        <button class="btn primary" id="tk-apply-type"></button>
        <button class="btn" id="tk-save-colours">${L('احفظ الألوان في عيناتي', 'Save the colours to my swatches')}</button>
      </div>
      <div class="small-note" id="tk-result"></div>
    </div>`;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function section(title, rows) {
    if (!rows.length) return '';
    return `<div style="margin-bottom:10px">
      <div class="small-note" style="margin-bottom:4px">${title}</div>
      <ul class="list-plain">${rows.join('')}</ul>
    </div>`;
  }

  function render(root) {
    const body = root.querySelector('#tk-body');
    const host = root.querySelector('#tk-sections');
    const state = root.querySelector('#tk-state');
    if (!tokens || !host || !body) return;
    body.hidden = false;
    const colourRows = tokens.colours.map((c) => `<li>
      <span class="row" style="gap:6px;align-items:center">
        <span style="width:16px;height:16px;border-radius:4px;border:1px solid var(--line);background:${c.value}"></span>
        <span dir="ltr">${c.name}</span>
      </span>
      <span class="small-note"><span dir="ltr">${esc(c.value)}</span> · ${c.share}%</span>
    </li>`);
    const typeRows = tokens.type.map((t) => `<li><span dir="ltr">${t.name}</span><span class="small-note"><span dir="ltr">${t.value}px</span></span></li>`);
    const spaceRows = tokens.spacing.map((s) => `<li><span dir="ltr">${s.name}</span><span class="small-note"><span dir="ltr">${s.value}px</span></span></li>`);
    const radiusRows = tokens.radius.map((r) => `<li><span dir="ltr">${r.name}</span><span class="small-note"><span dir="ltr">${r.value}px</span></span></li>`);
    host.innerHTML =
      section(L('ألوان', 'Colours'), colourRows) +
      section(L('مقاسات النص', 'Type sizes'), typeRows) +
      section(tokens.baseSource === 'measured'
        ? L(`المسافات — الأساس <span dir="ltr">${tokens.base}px</span> مقاس من <span dir="ltr">${tokens.measuredGaps}</span> فراغ، والقيم دي مضاعفاته`, `Spacing — base <span dir="ltr">${tokens.base}px</span> measured from <span dir="ltr">${tokens.measuredGaps}</span> gaps; the values below are its multiples`)
        : L(`المسافات — الأساس <span dir="ltr">${tokens.base}px</span> (افتراضي: الفراغات المقاسة <span dir="ltr">${tokens.measuredGaps}</span> قليلة إنها تقرأ إيقاع)`, `Spacing — base <span dir="ltr">${tokens.base}px</span> (default: only <span dir="ltr">${tokens.measuredGaps}</span> gaps measured, too few to read a rhythm)`), spaceRows) +
      section(L('أنصاف الأقطار', 'Radii'), radiusRows);
    if (!tokens.colours.length && !tokens.type.length && !tokens.spacing.length) {
      host.innerHTML = `<p class="small-note">${L('التصميم فاضي — مفيش أرقام أستخرجها.', 'The design is empty — there are no numbers to extract.')}</p>`;
    }
    const spaceBtn = root.querySelector('#tk-apply-space');
    if (spaceBtn) spaceBtn.textContent = L(`وحّد المسافات على شبكة ${tokens.base}px`, `Snap spacing to the ${tokens.base}px grid`);
    const typeBtn = root.querySelector('#tk-apply-type');
    if (typeBtn) typeBtn.textContent = L('طبّق مقاسات النص على التوكنز', 'Apply the type tokens to the text');
    if (state) state.textContent = L(`التوكنز: ${tokens.colours.length} لون · ${tokens.type.length} مقاس نص · ${tokens.spacing.length} مسافة · ${tokens.radius.length} نصف قطر.`, `Tokens: ${tokens.colours.length} colours · ${tokens.type.length} type sizes · ${tokens.spacing.length} spacing steps · ${tokens.radius.length} radii.`);
  }

  function build(root) {
    const res = extractTokens(store);
    const state = root.querySelector('#tk-state');
    if (!res.ok) {
      if (state) state.textContent = L('مش قادر أستخرج التوكنز من التصميم ده.', 'Could not extract tokens from this design.');
      return;
    }
    tokens = res.tokens;
    saveTokens(store, tokens);
    render(root);
  }

  function bind(root) {
    // The panel used to open with no tokens at all, so both "apply" buttons returned silently — a button
    // that does nothing on the first press. The numbers come off the design the moment it opens.
    if (!tokens) build(root);
    root.querySelector('#tk-build')?.addEventListener('click', () => build(root));
    root.querySelector('#tk-apply-space')?.addEventListener('click', () => {
      if (!tokens) return;
      const res = applySpacing(store, tokens.base);
      const out = root.querySelector('#tk-result');
      if (out) out.textContent = res.moved
        ? L(`اتحرّك ${res.moved} من ${res.layers} طبقة على شبكة ${res.unit}px (مجموع الإزاحة ${res.total}px).`, `${res.moved} of ${res.layers} layers moved onto the ${res.unit}px grid (total shift ${res.total}px).`)
        : L(`كل الطبقات (${res.layers}) على الشبكة خلاص — مفيش حاجة اتحركت.`, `All ${res.layers} layers already sit on the grid — nothing moved.`);
    });
    root.querySelector('#tk-apply-type')?.addEventListener('click', () => {
      if (!tokens) return;
      const res = applyType(store, tokens);
      const out = root.querySelector('#tk-result');
      if (out) out.textContent = res.layers
        ? L(`اتظبط ${res.changed} من ${res.layers} طبقة نص على خطوة ${res.step}px.`, `${res.changed} of ${res.layers} text layers snapped to the ${res.step}px step.`)
        : L('مفيش طبقات نص في التصميم.', 'There are no text layers in the design.');
    });
    root.querySelector('#tk-save-colours')?.addEventListener('click', () => {
      if (!tokens) return;
      let added = 0;
      for (const c of tokens.colours) {
        const r = addSwatch(c.value);
        if (r && r.ok) added += 1;
      }
      const out = root.querySelector('#tk-result');
      if (out) out.textContent = added
        ? L(`اتحفظ ${added} لون في عيناتي.`, `${added} colours saved to your swatches.`)
        : L('ألوان التوكنز موجودة في عيناتك خلاص.', 'The token colours are already in your swatches.');
    });
    root.querySelector('#tk-css')?.addEventListener('click', async () => {
      if (!tokens) build(root);
      const css = tokensToCss(tokens);
      const out = root.querySelector('#tk-result');
      try {
        await navigator.clipboard.writeText(css);
        if (out) out.textContent = L('الـCSS اتنسخ — ${lines} توكن.'.replace('${lines}', String((css.match(/--/g) || []).length)), `CSS copied — ${(css.match(/--/g) || []).length} tokens.`);
      } catch {
        if (out) out.textContent = css;
      }
    });
    root.querySelector('#tk-json')?.addEventListener('click', () => {
      if (!tokens) build(root);
      const blob = new Blob([tokensToJson(tokens)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(store.doc?.name || 'design').replace(/\s+/g, '-')}-tokens.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      const out = root.querySelector('#tk-result');
      if (out) out.textContent = L('نزل ملف JSON بصيغة design-tokens.', 'Downloaded a design-tokens JSON file.');
    });
    if (tokens) render(root);
  }

  return { title: L('توكنز التصميم', 'Design tokens'), html, bind };
}
