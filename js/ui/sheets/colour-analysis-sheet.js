// Colour and lighting panel (req. 3): the palette the design really uses, its light distribution,
// its temperature, how far apart its colours are, and the hue relationship — all measured.
import { getLang } from '../../core/i18n.js';
import { analyseImage } from '../../engines/colour-analysis.js';
import { flatten } from '../../engines/export-engine.js';
import { addSwatch } from '../../engines/palette.js';

export function colourAnalysisSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const VERDICT = {
    warm: L('دافي', 'warm'),
    cool: L('بارد', 'cool'),
    neutral: L('محايد', 'neutral'),
    monochrome: L('لون واحد', 'monochrome'),
    analogous: L('ألوان متجاورة', 'analogous'),
    complementary: L('متكاملة', 'complementary'),
    split: L('متقابلة جزئيًا', 'split-complementary'),
    'triadic-or-more': L('ثلاثية أو أكتر', 'triadic or more')
  };

  const html = `
    <div class="group">
      <h3>${L('البالِت المستخدم فعلًا', 'The palette actually used')}</h3>
      <p class="small-note">${L('بيتحسب من بكسلات التصميم كله (مش من أسماء الطبقات). النسبة = قد إيه اللون ده مالي التصميم.', 'Measured from the pixels of the whole design (not from layer names). The share is how much of the design that colour fills.')}</p>
      <div id="ca-palette" class="row wrap" style="gap:8px;margin-top:8px"></div>
      <div class="row wrap" style="gap:6px;margin-top:10px">
        <button class="btn primary" id="ca-save">${L('احفظ البالِت في عيناتي', 'Save the palette to my swatches')}</button>
        <button class="btn" id="ca-copy">${L('انسخ الألوان', 'Copy the colours')}</button>
        <button class="btn" id="ca-run">${L('حلّل تاني', 'Analyse again')}</button>
      </div>
      <div class="small-note" id="ca-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${L('الإضاءة', 'Lighting')}</h3>
      <div id="ca-light"></div>
      <p class="small-note">${L('التوزيع على ثلاث درجات: ظل (تحت ٢٠٪ سطوع) · وسط · ضوء (فوق ٨٠٪). تصميم كله «وسط» بيبان مسطّح، وكله ظل بيبان غامق.', 'Distribution across three bands: shadow (under 20% luminance) · midtone · highlight (over 80%). An all-midtone design reads flat; an all-shadow one reads dark.')}</p>
    </div>
    <div class="group">
      <h3>${L('اللون والحرارة والتباين', 'Colour, temperature and contrast')}</h3>
      <div class="list-plain" id="ca-facts"></div>
    </div>`;

  function render(root) {
    const state = root.querySelector('#ca-state');
    const paletteHost = root.querySelector('#ca-palette');
    const lightHost = root.querySelector('#ca-light');
    const facts = root.querySelector('#ca-facts');
    let analysis = null;
    try {
      const canvas = flatten(store.doc, { opaque: false });
      analysis = analyseImage(canvas);
    } catch (err) {
      analysis = { ok: false, reason: 'render' };
    }
    if (!analysis || !analysis.ok) {
      if (paletteHost) paletteHost.innerHTML = `<span class="small-note">${L('مش قادر أحلّل التصميم دلوقتي.', 'Could not analyse the design right now.')}</span>`;
      return null;
    }
    if (paletteHost) {
      paletteHost.innerHTML = analysis.palette.map((p) => `
        <div style="display:flex;flex-direction:column;align-items:center;gap:4px">
          <span style="width:44px;height:44px;border-radius:10px;border:1px solid var(--line);background:${p.hex}"></span>
          <span class="small-note" dir="ltr" style="font-size:10px">${p.hex}</span>
          <span class="small-note" style="font-size:10px">${p.share}%</span>
        </div>`).join('');
    }
    if (lightHost) {
      const bars = [
        [L('ظل', 'Shadow'), analysis.lighting.shadows, '#3a3a4a'],
        [L('وسط', 'Midtone'), analysis.lighting.midtones, '#8a8a9a'],
        [L('ضوء', 'Highlight'), analysis.lighting.highlights, '#e8e8f0']
      ];
      lightHost.innerHTML = bars.map(([label, pct, colour]) => `
        <div class="row" style="gap:8px;align-items:center;margin-top:6px">
          <span class="small-note" style="width:52px">${label}</span>
          <span style="flex:1;height:10px;border-radius:999px;background:var(--panel-3);overflow:hidden">
            <span style="display:block;height:100%;width:${pct}%;background:${colour}"></span>
          </span>
          <span class="small-note" style="width:38px;text-align:end">${pct}%</span>
        </div>`).join('');
    }
    if (facts) {
      const rows = [
        [L('الحرارة', 'Temperature'), `${analysis.temperature} — ${VERDICT[analysis.temperatureVerdict]}`],
        [L('التشبع المتوسط', 'Average saturation'), `${analysis.saturation}%`],
        [L('علاقة الألوان', 'Hue relationship'), `${VERDICT[analysis.harmony] || analysis.harmony} ${analysis.harmonyDetail}`],
        [L('أقرب لونين', 'Closest two colours'), `${analysis.contrast.closest ? `${analysis.contrast.closest.a} ↔ ${analysis.contrast.closest.b} = ${analysis.contrast.closest.contrast}:1` : '—'}`],
        [L('أقصى مدى تباين', 'Full contrast range'), `${analysis.contrast.darkest} ↔ ${analysis.contrast.lightest} = ${analysis.contrast.range}:1`],
        [L('البكسلات المقاسة', 'Pixels sampled'), `${analysis.sampled}`]
      ];
      facts.innerHTML = rows.map(([k, v]) => `<li><span>${k}</span><span class="small-note">${v}</span></li>`).join('');
    }
    if (state) state.textContent = L(`اتحلّل ${analysis.sampled} بكسل (خطوة ${analysis.step}).`, `Analysed ${analysis.sampled} pixels (step ${analysis.step}).`);
    return analysis;
  }

  function bind(root) {
    let last = render(root);
    root.querySelector('#ca-run')?.addEventListener('click', () => { last = render(root); });
    root.querySelector('#ca-save')?.addEventListener('click', () => {
      if (!last || !last.ok) return;
      let added = 0;
      for (const p of last.palette) {
        const res = addSwatch(p.hex);
        if (res && res.ok) added += 1;
      }
      const state = root.querySelector('#ca-state');
      if (state) state.textContent = added
        ? L(`اتحفظ ${added} لون في عيناتي.`, `${added} colours saved to your swatches.`)
        : L('الألوان دي موجودة في عيناتك خلاص.', 'Those colours are already in your swatches.');
    });
    root.querySelector('#ca-copy')?.addEventListener('click', async () => {
      if (!last || !last.ok) return;
      const text = last.palette.map((p) => p.hex).join(' ');
      const state = root.querySelector('#ca-state');
      try {
        await navigator.clipboard.writeText(text);
        if (state) state.textContent = L('الألوان اتنسخت.', 'The colours were copied.');
      } catch {
        if (state) state.textContent = text;
      }
    });
  }

  return { title: L('تحليل الألوان والإضاءة', 'Colour and lighting'), html, bind };
}
