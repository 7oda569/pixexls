// Reference analysis (req. 4): a reference picture next to the design, compared on what can be
// measured — palette and shares, light bands, temperature, saturation — with actions that move the
// design toward the reference and a re-measurement that says whether the gap actually closed.
import { getLang } from '../../core/i18n.js';
import { analyseReference, compareWithReference, measureCurrent, applyTemperature, applySaturation } from '../../engines/reference-analysis.js';
import { addSwatch } from '../../engines/palette.js';
import { checkFile, reasonText } from '../../engines/file-guard.js';

export function referenceSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  let reference = null;      // { canvas, analysis }
  let comparison = null;

  const html = `
    <div class="group">
      <h3>${L('صورة المرجع', 'The reference picture')}</h3>
      <p class="small-note">${L('اختار صورة بتعجبك، والبرنامج بيقيس ألوانها وإضاءتها ويقارنها بتصميمك. المقارنة على اللي بيتقاس بس (ألوان، إضاءة، حرارة، تشبع) — التكوين والمحتوى مش بيتقارنوا.', 'Pick a picture you like; the editor measures its colours and light and compares them with your design. The comparison covers what can be measured (colour, lighting, temperature, saturation) — composition and content are not compared.')}</p>
      <div style="display:flex;gap:12px;align-items:flex-start;margin-top:8px">
        <div id="ref-preview" style="flex:0 0 auto"></div>
        <div style="flex:1;min-width:0">
          <div class="row wrap" style="gap:6px">
            <label class="btn primary" for="ref-file" style="cursor:pointer">${L('اختار صورة مرجع', 'Choose a reference')}</label>
            <input id="ref-file" type="file" accept="image/*" hidden>
            <button class="btn" id="ref-clear">${L('شيل المرجع', 'Clear the reference')}</button>
          </div>
          <div class="small-note" id="ref-state" role="status" aria-live="polite" style="margin-top:6px"></div>
        </div>
      </div>
    </div>
    <div class="group" id="ref-compare" hidden>
      <h3>${L('الفرق بالأرقام', 'The difference, in numbers')}</h3>
      <div id="ref-score" style="margin-bottom:8px"></div>
      <div id="ref-palettes" class="row wrap" style="gap:10px"></div>
      <ul class="list-plain" id="ref-rows" style="margin-top:8px"></ul>
      <div class="row wrap" style="gap:6px;margin-top:10px">
        <button class="btn primary" id="ref-temp">${L('قرّب الحرارة من المرجع', 'Move temperature toward the reference')}</button>
        <button class="btn primary" id="ref-sat">${L('قرّب التشبع من المرجع', 'Move saturation toward the reference')}</button>
        <button class="btn" id="ref-save">${L('احفظ بالِت المرجع في عيناتي', 'Save the reference palette to my swatches')}</button>
      </div>
      <p class="small-note">${L('كل ضغطة بتقرّب خطوة محدودة (الحرارة ±٤٠ من مقياس ٢٥٥، التشبع ±٤٠٪) — اضغط تاني لو محتاج أكتر، والرقم بعد كل ضغطة هو الحكم.', 'Each press moves a bounded step (temperature ±40 on a 255 scale, saturation ±40%) — press again for more, and the number after each press is the judge.')}</p>
      <div class="small-note" id="ref-result"></div>
    </div>`;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function swatches(host, palette, label) {
    return `<div>
      <div class="small-note" style="margin-bottom:4px">${esc(label)}</div>
      <div class="row wrap" style="gap:8px">${palette.map((p) => `
        <div style="display:flex;flex-direction:column;align-items:center;gap:2px">
          <span style="width:38px;height:38px;border-radius:9px;border:1px solid var(--line);background:${p.hex}"></span>
          <span class="small-note" dir="ltr" style="font-size:10px">${p.hex}</span>
          <span class="small-note" style="font-size:10px">${p.share}%</span>
        </div>`).join('')}</div>
    </div>`;
  }

  function renderCompare(root) {
    const group = root.querySelector('#ref-compare');
    if (!group) return;
    if (!reference || !comparison || !comparison.ok) { group.hidden = true; return; }
    group.hidden = false;
    const c = comparison;
    const score = root.querySelector('#ref-score');
    if (score) {
      score.innerHTML = `<div class="small-note">${L('تشابه البالِت', 'Palette similarity')}: <b>${c.paletteScore}%</b> ${L('(متوسط مرجّح بنِسَب المرجع)', '(weighted by the reference shares)')}</div>`;
    }
    const host = root.querySelector('#ref-palettes');
    if (host) {
      host.innerHTML = swatches(host, c.ref.palette.slice(0, 4), L('المرجع', 'Reference')) +
        swatches(host, c.cur.palette.slice(0, 4), L('تصميمك', 'Your design')).replace('<div>', '<div style="padding-inline-start:12px;border-inline-start:1px solid var(--line)">');
    }
    const rows = root.querySelector('#ref-rows');
    if (rows) {
      const items = [];
      for (const p of c.palette) {
        items.push([`<span dir="ltr">${esc(p.refHex)}</span> (${p.refShare}%)`, L(`أقرب لون عندك <span dir="ltr">${esc(p.nearHex)}</span> — تشابه ${p.similarity}%`, `nearest colour in yours <span dir="ltr">${esc(p.nearHex)}</span> — ${p.similarity}% similar`)]);
      }
      items.push([L('الظل', 'Shadow'), `${c.ref.lighting.shadows}% ${L('مقابل', 'vs')} ${c.cur.lighting.shadows}% (${c.lighting.shadows >= 0 ? '+' : ''}${c.lighting.shadows})`]);
      items.push([L('الوسط', 'Midtone'), `${c.ref.lighting.midtones}% ${L('مقابل', 'vs')} ${c.cur.lighting.midtones}% (${c.lighting.midtones >= 0 ? '+' : ''}${c.lighting.midtones})`]);
      items.push([L('الضوء', 'Highlight'), `${c.ref.lighting.highlights}% ${L('مقابل', 'vs')} ${c.cur.lighting.highlights}% (${c.lighting.highlights >= 0 ? '+' : ''}${c.lighting.highlights})`]);
      items.push([L('الحرارة', 'Temperature'), `${c.ref.temperature} ${L('مقابل', 'vs')} ${c.cur.temperature} — ${L('الفجوة', 'gap')} <span dir="ltr">${c.temperatureGap > 0 ? '+' : ''}${c.temperatureGap}</span>`]);
      items.push([L('التشبع', 'Saturation'), `${c.ref.saturation}% ${L('مقابل', 'vs')} ${c.cur.saturation}% — ${L('الفجوة', 'gap')} <span dir="ltr">${c.saturationGap > 0 ? '+' : ''}${c.saturationGap}</span>`]);
      // The label side carries its own <span dir="ltr"> around hex codes (they flip in RTL), so the
      // hex text is escaped where it is built and the markup is rendered as markup.
      rows.innerHTML = items.map(([a, b]) => `<li><span>${a}</span><span class="small-note">${b}</span></li>`).join('');
    }
  }

  async function loadFile(root, file) {
    const state = root.querySelector('#ref-state');
    // The name is not evidence (req. 336): the first bytes decide whether this is an image at all.
    const guard = await checkFile(file, { expect: 'image' }).catch(() => ({ ok: false, reason: 'read' }));
    if (!guard.ok) {
      if (state) state.textContent = `${reasonText(guard.reason, getLang() === 'ar')} — ${file.name}`;
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => rej(new Error('decode'));
        im.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      const analysis = analyseReference(canvas);
      if (!analysis.ok) throw new Error(analysis.reason || 'analysis');
      reference = { canvas, analysis, name: file.name };
      comparison = compareWithReference(analysis, measureCurrent(store));
      const preview = root.querySelector('#ref-preview');
      if (preview) {
        preview.innerHTML = `<img alt="${esc(file.name)}" src="${url}" style="max-width:100%;max-height:120px;border-radius:10px;border:1px solid var(--line)">`;
      }
      if (state) state.textContent = L(`المرجع: ${file.name} — ${analysis.sampled} بكسل مقاس.`, `Reference: ${file.name} — ${analysis.sampled} pixels measured.`);
      renderCompare(root);
    } catch (err) {
      if (state) state.textContent = L('مش قادر أقرا الصورة دي.', 'Could not read that picture.');
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  }

  // After a correction: measure again and say whether the gap closed, by how much.
  function afterAction(root, label, beforeGap, gapNow, unit = '') {
    const out = root.querySelector('#ref-result');
    if (!out) return;
    const closed = Math.abs(beforeGap) - Math.abs(gapNow);
    out.textContent = closed > 0
      ? L(`${label}: الفجوة كانت ${beforeGap}${unit} وبقت ${gapNow}${unit} — قربت ${Math.round(closed * 10) / 10}${unit}.`, `${label}: the gap was ${beforeGap}${unit} and is now ${gapNow}${unit} — closed by ${Math.round(closed * 10) / 10}${unit}.`)
      : L(`${label}: الفجوة كانت ${beforeGap}${unit} وبقت ${gapNow}${unit} — مقربتش. الأداة بتقيس وبتقول، مش بتوعد.`, `${label}: the gap was ${beforeGap}${unit} and is now ${gapNow}${unit} — it did not close. The tool measures and says so; it does not promise.`);
  }

  function bind(root) {
    const input = root.querySelector('#ref-file');
    input?.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (file) loadFile(root, file);
    });
    root.querySelector('#ref-clear')?.addEventListener('click', () => {
      reference = null;
      comparison = null;
      const preview = root.querySelector('#ref-preview');
      if (preview) preview.innerHTML = '';
      const state = root.querySelector('#ref-state');
      if (state) state.textContent = L('اتشال المرجع.', 'The reference was cleared.');
      renderCompare(root);
    });
    root.querySelector('#ref-temp')?.addEventListener('click', () => {
      if (!comparison?.ok) return;
      const before = comparison.temperatureGap;
      const res = applyTemperature(store, before);
      const state = root.querySelector('#ref-result');
      if (!res.ok) {
        if (state) state.textContent = L('مفيش طبقة صورة أعدّلها، أو الفجوة صفر.', 'There is no image layer to adjust, or the gap is zero.');
        return;
      }
      comparison = compareWithReference(reference.analysis, measureCurrent(store));
      renderCompare(root);
      afterAction(root, L('الحرارة', 'Temperature'), before, comparison.temperatureGap);
    });
    root.querySelector('#ref-sat')?.addEventListener('click', () => {
      if (!comparison?.ok) return;
      const before = comparison.saturationGap;
      const res = applySaturation(store, before);
      const state = root.querySelector('#ref-result');
      if (!res.ok) {
        if (state) state.textContent = L('مفيش طبقة صورة أعدّلها، أو الفجوة صفر.', 'There is no image layer to adjust, or the gap is zero.');
        return;
      }
      comparison = compareWithReference(reference.analysis, measureCurrent(store));
      renderCompare(root);
      afterAction(root, L('التشبع', 'Saturation'), before, comparison.saturationGap, '%');
    });
    root.querySelector('#ref-save')?.addEventListener('click', () => {
      if (!reference?.analysis) return;
      let added = 0;
      for (const p of reference.analysis.palette) {
        const r = addSwatch(p.hex);
        if (r && r.ok) added += 1;
      }
      const state = root.querySelector('#ref-result');
      if (state) state.textContent = added
        ? L(`اتحفظ ${added} لون من المرجع في عيناتي.`, `${added} reference colours saved to your swatches.`)
        : L('ألوان المرجع موجودة في عيناتك خلاص.', 'The reference colours are already in your swatches.');
    });
  }

  return { title: L('تحليل المرجع', 'Reference analysis'), html, bind };
}
