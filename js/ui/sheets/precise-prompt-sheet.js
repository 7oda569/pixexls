// «البرومبت الدقيق» — one screen, four steps, none of them hidden: build the prompt from the idea, the
// reference picture's measurements, the precision values and the realism layer; generate from here;
// measure what came back automatically; and turn the gap into a suggestion. The suggestion never edits
// the prompt, and the screen says out loud that a provider without a seed can only be measured for
// closeness.
import { getLang } from '../../core/i18n.js';
import { buildPrompt, promptBlock, DESIGN_TYPES } from '../../engines/prompt-engine.js';
import { measuresFor } from '../../engines/precision-lexicon.js';
import { readPicture, readDataUrl } from '../../engines/generation-sensor.js';
import { generateImage } from '../../engines/ai-engine.js';
import { status as aiStatus } from '../../engines/ai-engine.js';
import { presetAiPrompt } from './ai-sheet.js';

let state = { idea: '', design: 'post', realism: false, built: null, reading: null, picture: null };

export function precisePromptSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const ai = aiStatus();

  const html = `
    <div class="group">
      <h3>${L('١ · ابنِ', '1 · Build')}</h3>
      <textarea id="pp2-idea" class="text" rows="2" style="width:100%" placeholder="${L('فكرتك بالعربي', 'Your idea')}">${state.idea}</textarea>
      <div class="row wrap" style="gap:4px;margin-top:6px">
        ${DESIGN_TYPES.map((d) => `<button class="chip ${state.design === d.id ? 'on' : ''}" data-pp2-design="${d.id}">${ar ? d.ar : d.en}</button>`).join('')}
      </div>
      <div class="row wrap" style="gap:6px;margin-top:6px">
        <button class="btn" id="pp2-realism">${L('طبقة الواقعية (زيادة)', 'Realism layer (extra)')} · ${state.realism ? L('مفتوحة', 'on') : L('مقفولة', 'off')}</button>
        <button class="btn primary" id="pp2-build">${L('ابنِ البرومبت', 'Build the prompt')}</button>
      </div>
      <div class="small-note" id="pp2-built" style="margin-top:8px;white-space:pre-wrap">${state.built ? state.built.notes.join('\n') : L('لسه مفيش برومبت.', 'No prompt yet.')}</div>
    </div>

    <div class="group">
      <h3>${L('٢ · ولّد', '2 · Generate')}</h3>
      <div class="row wrap" style="gap:6px">
        <button class="btn" id="pp2-gen">${L('ولّد من نفس الشاشة', 'Generate from this screen')}</button>
      </div>
      <div class="small-note" id="pp2-genstate" style="margin-top:6px">${ai.note || ''}</div>
      <div id="pp2-preview" style="margin-top:8px"></div>
    </div>

    <div class="group">
      <h3>${L('٣ · قِس', '3 · Measure')}</h3>
      <div class="row wrap" style="gap:6px">
        <input type="file" id="pp2-file" accept="image/*" style="max-width:100%">
      </div>
      <p class="small-note">${L('أو سيبها — القياس بيحصل لوحده على الصورة اللي اتولدت فوق.', 'Or leave it — the picture generated above is measured by itself.')}</p>
      <div id="pp2-rows" style="margin-top:8px"></div>
      <div class="small-note" id="pp2-verdict" style="margin-top:6px;font-weight:600"></div>
    </div>

    <div class="group">
      <h3>${L('٤ · صحّح', '4 · Correct')}</h3>
      <div class="small-note" id="pp2-fix" style="white-space:pre-wrap">${L('الاقتراح بيظهر بعد القياس. البرومبت مش بيتعدّل لوحده.', 'The suggestion appears after a measurement. The prompt is never edited by itself.')}</div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn" id="pp2-regen" hidden>${L('عيد التوليد', 'Generate again')}</button>
      </div>
      <p class="small-note" style="margin-top:8px">${L('المزوّد مش ثابت: نفس البرومبت مرتين بيطلع صورتين مختلفتين (٧٩٪ من البكسلات). الرقم هنا بيقيس قرب من اللي طلبته، مش تطابق.', 'The provider has no seed: the same prompt twice gives two different pictures (79% of pixels). This measures closeness, not a match.')}</p>
    </div>`;

  function bind(root) {
    const idea = root.querySelector('#pp2-idea');
    const built = root.querySelector('#pp2-built');
    const rows = root.querySelector('#pp2-rows');
    const verdict = root.querySelector('#pp2-verdict');
    const fix = root.querySelector('#pp2-fix');
    const regen = root.querySelector('#pp2-regen');
    const genState = root.querySelector('#pp2-genstate');

    const rebuild = () => {
      const asked = measuresFor({ idea: idea.value, presetId: null, emptySpace: 'none', aspect: '1:1' });
      const r = buildPrompt(idea.value, { design: state.design, style: 'photo', realism: state.realism });
      if (!r.ok) { built.textContent = L('اكتب فكرة الأول.', 'Write an idea first.'); state.built = null; return; }
      state.built = r;
      state.asked = asked;
      built.textContent = `${r.notes.join('\n')}\n\n${r.prompt}`;
    };

    root.querySelectorAll('[data-pp2-design]').forEach((b) => b.addEventListener('click', () => {
      state.design = b.dataset.pp2Design;
      root.querySelectorAll('[data-pp2-design]').forEach((x) => x.classList.toggle('on', x.dataset.pp2Design === state.design));
      if (idea.value.trim()) rebuild();
    }));
    root.querySelector('#pp2-realism')?.addEventListener('click', (e) => {
      state.realism = !state.realism;
      e.currentTarget.textContent = `${L('طبقة الواقعية (زيادة)', 'Realism layer (extra)')} · ${state.realism ? L('مفتوحة', 'on') : L('مقفولة', 'off')}`;
      if (idea.value.trim()) rebuild();
    });
    root.querySelector('#pp2-build')?.addEventListener('click', rebuild);

    root.querySelector('#pp2-gen')?.addEventListener('click', () => {
      if (!state.built) { genState.textContent = L('ابنِ البرومبت الأول.', 'Build the prompt first.'); return; }
      const r = state.built;
      presetAiPrompt({ prompt: r.prompt, width: 1024, height: 1024, seed: r.seed, negative: r.negative, design: r.design });
      genState.textContent = L('البرومبت اتحط في المولّد — كمّل التوليد هناك.', 'The prompt is loaded in the generator — finish there.');
      handlers.openSheet?.('ai');
    });

    const showReading = (reading) => {
      if (!reading || !reading.ok) { verdict.textContent = L('الصورة مش مقروءة.', 'The picture could not be read.'); return; }
      state.reading = reading;
      rows.innerHTML = reading.rows.map((r) => `<div class="row" style="justify-content:space-between;gap:8px;margin:2px 0">
        <span class="small-note">${r.label}</span>
        <span class="small-note">${L('المطلوب', 'asked')}: <b>${r.required}</b></span>
        <span class="small-note">${L('اللي طلع', 'got')}: <b>${r.actual}</b></span>
        <span class="small-note" style="color:${r.close ? '#63c47a' : '#e06c5a'}">${r.delta === null ? '—' : `${r.delta > 0 ? '+' : ''}${r.delta}${r.unit}`}</span>
      </div>`).join('');
      verdict.textContent = reading.sentence;
      verdict.style.color = reading.verdict === 'close' ? '#63c47a' : '#e06a58';
      fix.textContent = reading.suggestion ? `${L('اقتراح', 'Suggestion')}: ${reading.suggestion}` : L('مفيش اقتراح — القياس جوّه السماحية.', 'No suggestion — the reading is within tolerance.');
      regen.hidden = reading.verdict !== 'far';
    };

    // Generation happens here: the prompt goes out, the picture comes back into this screen, and it is
    // measured immediately. Nothing is opened, and the prompt is not touched.
    const preview = root.querySelector('#pp2-preview');
    const runGeneration = async (seedBump = 0) => {
      if (!state.built) { genState.textContent = L('ابنِ البرومبت الأول.', 'Build the prompt first.'); return; }
      const btn = root.querySelector('#pp2-gen');
      btn.disabled = true;
      if (regen) regen.disabled = true;
      const t0 = Date.now();
      const tick = setInterval(() => {
        const s = Math.round((Date.now() - t0) / 1000);
        genState.textContent = L(`بيولّد… ${s} ثانية`, `Generating… ${s}s`);
      }, 500);
      genState.textContent = L('بيولّد… ٠ ثانية', 'Generating… 0s');
      const r = await generateImage(state.built.prompt, { width: 1024, height: 1024, seed: (state.built.seed || 0) + seedBump, negative: state.built.negative || '' });
      clearInterval(tick);
      btn.disabled = false;
      if (regen) regen.disabled = false;
      if (!r.ok) {
        genState.textContent = r.reason === 'permissionDenied'
          ? L('إرسال البرومبت للمولّد مقفول في «صلاحيات الـAI».', 'Sending the prompt to the generator is off in AI permissions.')
          : r.reason === 'rateLimited'
            ? L('الحد المجاني: صورة كل ٤٥ ثانية.', 'Free limit: one image per 45s.')
            : r.reason === 'network' ? L('مفيش اتصال — جرّب تاني.', 'No connection — try again.') : L(`التوليد فشل: ${r.reason}`, `Generation failed: ${r.reason}`);
        return;
      }
      if (preview) preview.innerHTML = `<img alt="AI" src="${r.dataUrl}" style="max-width:100%;border-radius:10px">`;
      genState.textContent = L(`تم — ${Math.round(r.bytes / 1024)}KB · ${r.width}×${r.height}${r.ms ? ` · ${(r.ms / 1000).toFixed(1)} ثانية` : ''} — بيتقاس دلوقتي.`, `Done — ${Math.round(r.bytes / 1024)}KB · ${r.width}×${r.height} — measuring now.`);
      const reading = await readDataUrl(r.dataUrl, state.asked || measuresFor({}), ar ? 'ar' : 'en');
      showReading(reading);
    };
    root.querySelector('#pp2-gen')?.addEventListener('click', () => runGeneration(0));

    root.querySelector('#pp2-file')?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      const img = new Image();
      await new Promise((res) => { img.onload = res; img.onerror = res; img.src = url; });
      if (!img.naturalWidth) return;
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const reading = readPicture(ctx.getImageData(0, 0, canvas.width, canvas.height), state.asked || measuresFor({}), ar ? 'ar' : 'en');
      URL.revokeObjectURL(url);
      showReading(reading);
    });

    // «عيد التوليد» stays in this screen too: same prompt, next seed, measured again straight away.
    regen?.addEventListener('click', () => runGeneration(1));

    // A closed panel is not a lost reading: the last measurement comes back when the screen opens again.
    if (state.reading) showReading(state.reading);
    if (state.built) { const ideaEl = root.querySelector('#pp2-idea'); if (ideaEl && !ideaEl.value) ideaEl.value = state.idea; }
  }

  return { title: L('البرومبت الدقيق', 'Precise prompt'), html, bind };
}
