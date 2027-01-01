// The prompt builder, in the interface: one idea in Arabic or English, a ready brief, a ratio, and the
// place the design needs empty — out comes a prompt with every section's source named, the provider's
// real size, and its warnings in a bar you can see. The prompt is yours to edit afterwards: the engine
// never overwrites what you typed, and says so when a control change cannot be applied any more.
import { getLang } from '../../core/i18n.js';
import { buildImagePrompt, aspectFor, PACK } from '../../engines/prompt-builder.js';
import { measureImage } from '../../engines/reference-measure.js';
import { proofFor } from '../../engines/precision-lexicon.js';
import { generateImage } from '../../engines/ai-engine.js';

const RATIOS = ['1:1', '4:5', '3:4', '2:3', '9:16', '1:1.414', '3:2', '16:9', '21:9'];
const SPACES = [
  { id: 'none', ar: 'مفيش', en: 'None' },
  { id: 'top', ar: 'فوق', en: 'Top' },
  { id: 'bottom', ar: 'تحت', en: 'Bottom' },
  { id: 'left', ar: 'شمال', en: 'Left' },
  { id: 'right', ar: 'يمين', en: 'Right' }
];
const PROVIDERS = [
  { id: 'worker-flux', ar: 'السيرفر (أسرع · من غير علامة)', en: 'Server (faster · no watermark)' },
  { id: 'pollinations-sana', ar: 'Pollinations (احتياطي · فيه علامة)', en: 'Pollinations (fallback · has a watermark)' }
];

export function promptBuilderSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const state = { presetId: null, aspect: '4:5', space: 'none', provider: 'worker-flux', precision: true, reference: null, built: null, userEdited: false, lastImage: null };

  const html = `
    <div class="group">
      <h3>${L('ابنِ البرومبت', 'Build the prompt')}</h3>
      <p class="small-note">${L('اكتب فكرتك بالمصري أو الإنجليزي، أو اختار بريف جاهز. البرومبت بيطلع إنجليزي بأقسام مرتبة، وكل قسم مكتوب جنبه جه منين — وتقدر تعدّله قبل التوليد.', 'Write your idea in Arabic or English, or pick a ready brief. The prompt comes out in English with its sections in order, each labelled with where it came from — and you can edit it before generating.')}</p>
      <textarea class="text" id="pb-idea" rows="3" style="width:100%;margin-top:8px" placeholder="${L('مثال: بوستر مباراة كورة في استاد بالليل، مساحة فاضية فوق للعنوان', 'e.g. a football match poster in a floodlit stadium at night, empty space at the top for the headline')}"></textarea>
      <div class="row wrap" style="gap:8px;margin-top:10px;align-items:center">
        <button class="btn" id="pb-ref" type="button">${L('اقيس من صورة مرجعية', 'Measure a reference picture')}</button>
        <input type="file" id="pb-ref-file" accept="image/*" hidden>
        <span class="small-note" id="pb-ref-note">${L('الصورة بتتقري على جهازك — مش بتترفع لأي حتة.', 'The picture is measured on your device — it is never uploaded.')}</span>
      </div>
      <div id="pb-ref-out" style="margin-top:8px"></div>
      <div class="row wrap" style="gap:6px;margin-top:8px" id="pb-presets">
        ${PACK.presets.map((p) => `<button class="chip" id="pb-preset-${p.id}" data-preset="${p.id}" type="button">${ar ? p.ar : p.id}</button>`).join('')}
      </div>
    </div>

    <div class="group">
      <h3>${L('المقاس والمساحة', 'Size and empty space')}</h3>
      <div class="row wrap" style="gap:8px;margin-top:6px">
        <select class="sel" id="pb-aspect" aria-label="${L('النسبة', 'Ratio')}">
          ${RATIOS.map((r) => { const row = PACK.aspectTable.find((a) => a.ratio === r) || {}; return `<option value="${r}"${r === state.aspect ? ' selected' : ''}>${r} · ${ar ? (row.ar || '') : (row.use || '')}</option>`; }).join('')}
        </select>
        <select class="sel" id="pb-space" aria-label="${L('مكان المساحة الفاضية', 'Empty space')}">
          ${SPACES.map((s) => `<option value="${s.id}">${L('مساحة فاضية: ', 'Empty space: ')}${ar ? s.ar : s.en}</option>`).join('')}
        </select>
        <select class="sel" id="pb-provider" aria-label="${L('المزوّد', 'Provider')}">
          ${PROVIDERS.map((p) => `<option value="${p.id}">${ar ? p.ar : p.en}</option>`).join('')}
        </select>
      </div>
      <div class="row wrap" style="gap:6px;margin-top:8px;align-items:center">
        <button class="chip on" id="pb-precision" type="button" aria-pressed="true">${L('وضع الدقة — أرقام في كل قسم', 'Precision mode — a number in every section')}</button>
        <span class="small-note" id="pb-precision-note"></span>
      </div>
      <div class="small-note" id="pb-size-note" style="margin-top:6px"></div>
      <p class="small-note" id="pb-repeat-note" style="margin-top:6px">${L('المزوّد المجاني مش بيدي نفس الصورة مرتين: نفس البرومبت بالحرف بيطلع صورة مختلفة كل مرة (مالوش seed). فلو ولّدت تاني وطلعت مختلفة، ده مش عيب في البرومبت — ده سلوك المزوّد، ومقاس: صورتين لنفس البرومبت اختلفوا ٧٩٪ في البكسلات.', 'The free provider does not return the same picture twice: the same prompt, letter for letter, gives a different image each time (it takes no seed). So a second generation looking different is the provider, not your prompt — measured: two runs of one prompt differed on 79% of their pixels.')}</p>
    </div>

    <div class="group">
      <h3>${L('البرومبت', 'The prompt')}</h3>
      <div id="pb-warnings" hidden style="margin:6px 0;padding:8px 10px;border-radius:10px;background:rgba(250,204,21,.14);border:1px solid rgba(250,204,21,.5);color:#fde68a;font-size:12px;line-height:1.6"></div>
      <div id="pb-sections" class="small-note" style="margin:6px 0"></div>
      <textarea class="text" id="pb-prompt" rows="5" style="width:100%" placeholder="${L('دوس «ابنِ البرومبت» وهو يتكتب هنا — وبعدها تقدر تعدّله', 'Press “Build the prompt” and it lands here — you can edit it after that')}"></textarea>
      <div class="row wrap" style="gap:8px;margin-top:8px;align-items:center">
        <button class="btn primary" id="pb-build" type="button">${L('ابنِ البرومبت', 'Build the prompt')}</button>
        <button class="btn" id="pb-generate" type="button">${L('ولّد الصورة', 'Generate')}</button>
        <span class="small-note" id="pb-count"></span>
      </div>
      <div class="small-note" id="pb-note" style="margin-top:6px"></div>
      <div id="pb-preview" style="margin-top:8px"></div>
    </div>`;

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function bind(root) {
    const idea = root.querySelector('#pb-idea');
    const aspect = root.querySelector('#pb-aspect');
    const space = root.querySelector('#pb-space');
    const provider = root.querySelector('#pb-provider');
    const promptBox = root.querySelector('#pb-prompt');
    const sectionsBox = root.querySelector('#pb-sections');
    const warnBox = root.querySelector('#pb-warnings');
    const countBox = root.querySelector('#pb-count');
    const note = root.querySelector('#pb-note');
    const sizeNote = root.querySelector('#pb-size-note');
    const preview = root.querySelector('#pb-preview');
    const buildBtn = root.querySelector('#pb-build');
    const genBtn = root.querySelector('#pb-generate');

    const paintSize = () => {
      const a = aspectFor(aspect.value, provider.value);
      sizeNote.textContent = `${L('الحجم الحقيقي', 'Real size')}: ${a.width}×${a.height}${a.exact ? '' : ` — ${a.note}`}`;
    };

    const paintWarnings = (list) => {
      if (!list || !list.length) { warnBox.hidden = true; warnBox.innerHTML = ''; return; }
      warnBox.hidden = false;
      warnBox.innerHTML = list.map((w) => `• ${w.ar || w.en || w.id}`).join('<br>');
    };

    const paintSections = (sections) => {
      if (!sections || !sections.length) { sectionsBox.innerHTML = ''; return; }
      const label = { idea: L('من فكرتك', 'from your idea'), preset: L('من البريف', 'from the brief'), you: L('كتبته إنت', 'you wrote it'), default: L('افتراضي', 'default') };
      // The measurement sits next to the section exactly where its source does — a number with its unit,
      // and its reason on hover, so nothing in precision mode is a claim without a value.
      // .chip is a block button in this app, so a run of them stacks one per row; these are read-only
      // values, so they get their own inline row instead of fourteen full-width lines.
      // A value that came off a reference picture says so on the chip itself: the whole point of
      // measuring is that the person can tell a measured number from a rule's default at a glance.
      // Every value says how much it is worth: proven by a real generation, not proven, or not measured
      // at all yet. A number the provider ignores must not look like a number it obeys.
      const chips = (s) => (s.measures || []).map((m) => {
        const proof = proofFor(m.id);
        const tag = proof === 'proven' ? L('مثبت بالقياس', 'proven by measurement') + ' · '
          : proof === 'unproven' ? L('مش مثبت', 'not proven') + ' · '
          : proof === 'unmeasured' ? L('مش متقاس', 'not measured yet') + ' · '
          : m.from === 'measured' ? L('مقاس', 'measured') + ' · ' : '';
        const border = proof === 'proven' ? ';border-color:rgba(99,196,122,.7)'
          : proof === 'unproven' || proof === 'unmeasured' ? ';opacity:.72;border-style:dashed'
          : m.from === 'measured' ? ';border-color:rgba(250,204,21,.55)' : '';
        return `<span class="chip" title="${esc(m.why || '')}" style="cursor:default;display:inline-flex;width:auto;font-size:11px;padding:1px 7px;margin:0${border}">${esc(tag + m.text)}</span>`;
      }).join('');
      sectionsBox.innerHTML = sections.map((s) => `<div style="margin-bottom:4px"><b>${s.id}</b>: ${esc(s.en)} <span style="opacity:.65">— ${label[s.source] || s.source}</span>${chips(s) ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">${chips(s)}</div>` : ''}</div>`).join('');
    };

    const precisionBtn = root.querySelector('#pb-precision');
    const precisionNote = root.querySelector('#pb-precision-note');
    const paintPrecision = () => {
      if (!precisionBtn) return;
      precisionBtn.classList.toggle('on', state.precision);
      precisionBtn.setAttribute('aria-pressed', String(state.precision));
      const n = state.built && state.built.measures
        ? Object.entries(state.built.measures).filter(([k, v]) => k !== 'aspect' && v && v.value !== null && v.value !== undefined).length
        : 0;
      if (precisionNote) precisionNote.textContent = state.precision
        ? L(`${n} قيمة مقاسة بالأرقام — كل واحدة مكتوب جنبها مصدرها`, `${n} measured values — each one names where it came from`)
        : L('الوضع العادي: أوصاف بكلام من غير أرقام', 'Plain mode: words, no numbers');
    };

    const paintCount = () => {
      const max = state.built ? state.built.maxChars : null;
      const n = promptBox.value.length;
      countBox.textContent = max ? `${n} / ${max} ${L('حرف', 'chars')}` : `${n} ${L('حرف', 'chars')}`;
    };

    // A control change is a request to rebuild — unless the prompt has been edited by hand, in which
    // case rebuilding would throw that edit away, so it says so instead of doing it.
    const onChange = () => {
      paintSize();
      if (state.userEdited) {
        paintWarnings([{ ar: L('البرومبت معدّل بإيدك — التغييرات دي مش هتتطبق عليه. دوس «ابنِ البرومبت» لو عايز تبدأ منه تاني.', 'You edited the prompt by hand, so these changes will not touch it. Press “Build the prompt” to start again from them.') }]);
        return;
      }
      if (state.built) build();
    };

    const build = () => {
      const r = buildImagePrompt({
        idea: idea.value,
        presetId: state.presetId,
        aspect: aspect.value,
        emptySpace: space.value,
        provider: provider.value,
        precision: state.precision,
        measured: state.reference ? state.reference.measured : null
      });
      if (!r.ok) {
        state.built = null;
        paintWarnings([{ ar: r.message_ar || r.reason }]);
        paintSections([]);
        promptBox.value = '';
        paintCount();
        return;
      }
      state.built = r;
      state.userEdited = false;
      promptBox.value = r.prompt;
      paintSections(r.sections);
      paintWarnings(r.warnings);
      paintCount();
      paintSize();
      paintPrecision();
      if (note) note.textContent = L(`جاهز — ${r.chars} حرف · ${r.aspect.width}×${r.aspect.height}`, `Ready — ${r.chars} chars · ${r.aspect.width}×${r.aspect.height}`);
    };

    root.querySelectorAll('[data-preset]').forEach((btn) => btn.addEventListener('click', () => {
      state.presetId = state.presetId === btn.dataset.preset ? null : btn.dataset.preset;
      root.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('on', b.dataset.preset === state.presetId));
      const preset = PACK.presets.find((p) => p.id === state.presetId);
      if (preset && preset.aspect) { aspect.value = preset.aspect; }
      onChange();
    }));
    // A reference picture: read it here, measure it here, and let every measured value outrank the rule
    // that would otherwise have guessed it. The file input is the only way in, and nothing is uploaded.
    const refBtn = root.querySelector('#pb-ref');
    const refFile = root.querySelector('#pb-ref-file');
    const refOut = root.querySelector('#pb-ref-out');
    const refNote = root.querySelector('#pb-ref-note');
    const paintReference = () => {
      if (!refOut) return;
      if (!state.reference) { refOut.innerHTML = ''; return; }
      const m = state.reference;
      const chips = [
        m.colours.map((c) => `${c.hex} ${c.coverage}%`).join(' · '),
        `${m.light.angle}° ${m.light.soft ? L('ناعم', 'soft') : L('حاد', 'hard')}`,
        `${m.kelvin.kelvin}K ${L('تقديري', 'estimate')}`,
        `${m.stats.stops} stops`,
        `${m.place.centreX}% / ${m.place.centreY}%`
      ];
      refOut.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:4px">${chips.map((t) => `<span class="chip" style="cursor:default;display:inline-flex;width:auto;font-size:11px;padding:1px 7px;margin:0">${esc(t)}</span>`).join('')}</div>
        <p class="small-note" style="margin:6px 0 0">${L('القيم دي اتقاست من صورتك وبتغلب قواعد الجدول — وكل واحدة موسومة «اتقاس من الصورة» تحت.', 'These values were measured from your picture and outrank the table’s rules — each one is marked “measured” below.')}</p>`;
    };
    refBtn?.addEventListener('click', () => refFile?.click());
    refFile?.addEventListener('change', async () => {
      const file = refFile.files && refFile.files[0];
      if (!file) return;
      if (refNote) refNote.textContent = L('بيتقري…', 'Measuring…');
      try {
        const bitmap = await createImageBitmap(file);
        // 512 on the long side is enough for colour, light and placement, and keeps the loop instant.
        const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bitmap, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h);
        const m = measureImage({ data: data.data, width: w, height: h });
        m.ratio = `${bitmap.width}×${bitmap.height}`;
        state.reference = m;
        state.userEdited = false;
        if (refNote) refNote.textContent = `${L('اتقاست', 'Measured')} — ${bitmap.width}×${bitmap.height}`;
        paintReference();
        if (idea.value.trim() || state.presetId) build();
      } catch (err) {
        if (refNote) refNote.textContent = L('مش قادر أقرا الصورة دي — جرّب صورة تانية.', 'Could not read that picture — try another one.');
      }
    });

    precisionBtn?.addEventListener('click', () => {
      state.precision = !state.precision;
      state.userEdited = false;
      paintPrecision();
      if (idea.value.trim() || state.presetId) build();
    });
    aspect.addEventListener('change', onChange);
    space.addEventListener('change', onChange);
    provider.addEventListener('change', onChange);
    promptBox.addEventListener('input', () => {
      state.userEdited = true;
      paintCount();
    });
    buildBtn.addEventListener('click', build);

    genBtn.addEventListener('click', async () => {
      const prompt = promptBox.value.trim();
      if (!prompt) { if (note) note.textContent = L('ابنِ البرومبت الأول أو اكتبه بإيدك.', 'Build the prompt first, or write it yourself.'); return; }
      genBtn.disabled = true;
      if (note) note.textContent = L('بيولّد… (ممكن ياخد ثواني)', 'Generating… (this can take a few seconds)');
      const a = aspectFor(aspect.value, provider.value);
      // generateImage takes 'pollinations' to mean "skip the Worker and use the free fallback"; every
      // other value means the Worker first. The sheet's own ids are not the API's, so map them here.
      const apiProvider = provider.value === 'pollinations-sana' ? 'pollinations' : 'worker';
      const r = await generateImage(prompt, { width: a.width, height: a.height, provider: apiProvider });
      genBtn.disabled = false;
      if (r.ok) {
        state.lastImage = r.dataUrl;
        preview.innerHTML = `<img alt="${L('صورة مولّدة', 'Generated image')}" src="${r.dataUrl}" style="max-width:100%;border-radius:10px">`;
        const layer = store.doc ? store.addImageLayer(r.dataUrl, r.width, r.height, L('صورة مولّدة', 'Generated image')) : null;
        if (note) {
          note.textContent = `${L('تم', 'Done')} — ${Math.round(r.bytes / 1024)}KB · ${r.width}×${r.height}${r.ms ? ` · ${(r.ms / 1000).toFixed(1)} ${L('ثانية', 's')}` : ''}${r.provider === 'pollinations' ? L(' · Pollinations (الاحتياطي، فيها علامة)', ' · Pollinations (fallback, has a watermark)') : ''}${layer ? L(' · اتضافت كطبقة في التصميم ✓', ' · added as a layer ✓') : ''}`;
        }
        paintWarnings(r.provider === 'pollinations'
          ? [{ ar: L('الصورة دي جاية من Pollinations — فيها علامة صغيرة في الركن. تقدر تقصّها من «إضافات».', 'This picture came from Pollinations — it carries a small stamp in the corner. You can crop it from Add-ons.') }]
          : (state.built ? state.built.warnings : []));
        return;
      }
      const why = r.reason === 'permissionDenied'
        ? L('إرسال البرومبت لمولّد الصور مقفول في «صلاحيات الـAI».', 'Sending the prompt to the image generator is off in AI permissions.')
        : r.reason === 'rateLimited' ? L('الحد المجاني خلص دلوقتي — استنى شوية وجرّب.', 'The free limit is used up right now — wait a moment and try again.')
          : r.message || (r.reason === 'network' ? L('مفيش اتصال بالسيرفر.', 'Could not reach the server.') : `${L('التوليد فشل', 'Generation failed')}: ${r.reason}`);
      if (note) note.textContent = why;
      paintWarnings([{ ar: why }]);
    });

    paintSize();
    paintCount();
    paintPrecision();
    paintReference();
  }

  return { title: L('بناء البرومبت', 'Prompt builder'), html, bind };
}
