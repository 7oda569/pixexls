// «حاسّس الصورة» — after a picture is generated, measure it with the same instruments used for reference
// pictures, put the asked-for value next to the measured one, and say how close it came. Nothing is
// uploaded, nothing is generated here, and the prompt is never edited: a suggestion is offered, the
// person decides.
import { getLang } from '../../core/i18n.js';
import { measuresFor } from '../../engines/precision-lexicon.js';
import { readPicture, SENSOR_RULES } from '../../engines/generation-sensor.js';

export function sensorSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const asked = measuresFor({
    idea: store.promptIdea || '',
    presetId: store.promptPreset || null,
    emptySpace: 'none',
    aspect: '1:1'
  });

  const html = `
    <div class="group">
      <h3>${L('حاسّس الصورة', 'Picture sensor')}</h3>
      <p class="small-note">${L('بيقيس الصورة اللي اتولدت بنفس أدوات قياس الصورة المرجعية، ويقارنها باللي البرومبت طلبه — على جهازك، مفيش رفع، ومفيش توليد هنا.', 'Measures the generated picture with the same instruments as a reference picture and compares it to what the prompt asked — on your device, no upload, no generation here.')}</p>
      <div class="row wrap" style="gap:8px;margin-top:8px">
        <input type="file" id="sn-file" accept="image/*" style="max-width:100%">
      </div>
      <div class="small-note" id="sn-state" role="status" aria-live="polite" style="margin-top:8px">${L('اختار الصورة اللي اتولدت.', 'Pick the generated picture.')}</div>
    </div>
    <div class="group" id="sn-out" hidden>
      <div id="sn-rows"></div>
      <div class="small-note" id="sn-verdict" style="margin-top:8px;font-weight:600"></div>
      <div class="small-note" id="sn-caveat" style="margin-top:6px;opacity:.8"></div>
      <div class="small-note" id="sn-fix" style="margin-top:8px"></div>
      <div class="row wrap" style="gap:8px;margin-top:10px">
        <button class="btn" id="sn-regen" type="button" hidden>${L('عيد التوليد', 'Generate again')}</button>
      </div>
    </div>`;

  function bind(root) {
    const input = root.querySelector('#sn-file');
    const out = root.querySelector('#sn-out');
    const rowsBox = root.querySelector('#sn-rows');
    const verdict = root.querySelector('#sn-verdict');
    const caveat = root.querySelector('#sn-caveat');
    const fix = root.querySelector('#sn-fix');
    const regen = root.querySelector('#sn-regen');
    const state = root.querySelector('#sn-state');

    input?.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      if (state) state.textContent = L('بيتقاس…', 'Measuring…');
      const url = URL.createObjectURL(file);
      const img = new Image();
      await new Promise((res) => { img.onload = res; img.onerror = res; img.src = url; });
      if (!img.naturalWidth) { if (state) state.textContent = L('الصورة مش مقروءة.', 'The picture could not be read.'); return; }
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      // The measuring functions read pixels, not a canvas: they take ImageData.
      const reading = readPicture(ctx.getImageData(0, 0, canvas.width, canvas.height), asked, ar ? 'ar' : 'en');
      URL.revokeObjectURL(url);
      out.hidden = false;
      rowsBox.innerHTML = reading.rows.map((r) => `<div class="row" style="justify-content:space-between;gap:8px;margin:2px 0">
        <span class="small-note">${r.label}</span>
        <span class="small-note">${L('المطلوب', 'asked')}: <b>${r.required}</b></span>
        <span class="small-note">${L('اللي طلع', 'got')}: <b>${r.actual}</b></span>
        <span class="small-note" style="color:${r.close ? '#63c47a' : '#e06c5a'}">${r.delta === null ? '—' : `${r.delta > 0 ? '+' : ''}${r.delta}${r.unit}`}</span>
      </div>`).join('');
      verdict.textContent = reading.sentence;
      verdict.style.color = reading.verdict === 'close' ? '#63c47a' : '#e06a58';
      caveat.textContent = reading.caveat;
      fix.textContent = reading.suggestion ? L(`اقتراح للبرومبت: ${reading.suggestion}`, `Prompt suggestion: ${reading.suggestion}`) : '';
      if (state) state.textContent = L('القياس خلص.', 'Measured.');
      if (regen) {
        const canRegen = typeof handlers.regenerate === 'function';
        regen.hidden = !(reading.verdict === 'far' && canRegen);
        if (!regen.hidden) regen.onclick = () => handlers.regenerate();
      }
    });
  }

  return { title: L('حاسّس الصورة', 'Picture sensor'), html, bind };
}
