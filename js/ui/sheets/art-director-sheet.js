// The art director, in the interface: pick the frame, the light, the angle and the mood, and the panel
// writes the whole brief out — then the prompt builder turns it into the provider's prompt and the same
// panel generates the picture. Every choice shows its English clause before it is used, because a brief
// you cannot read is a brief you cannot correct.
import { getLang } from '../../core/i18n.js';
import { FRAMES, LIGHTS, ANGLES, MOODS, direct } from '../../engines/art-director.js';
import { buildImagePrompt } from '../../engines/prompt-builder.js';
import { generateImage } from '../../engines/ai-engine.js';
import { measureImage } from '../../engines/reference-measure.js';
import { lockFromReferences, lockSummary, skinTone } from '../../engines/person-lock.js';

const RATIOS = ['1:1', '4:5', '3:4', '9:16', '3:2', '16:9'];
const SPACES = [
  { id: 'none', ar: 'مفيش', en: 'None' },
  { id: 'top', ar: 'فوق', en: 'Top' },
  { id: 'bottom', ar: 'تحت', en: 'Bottom' },
  { id: 'left', ar: 'شمال', en: 'Left' },
  { id: 'right', ar: 'يمين', en: 'Right' }
];

export function artDirectorSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const opts = (list, cur) => list.map((x) => `<option value="${x.id}"${x.id === cur ? ' selected' : ''}>${ar ? x.ar : x.en}</option>`).join('');
  const state = { built: null, prompt: '', image: null, refs: [], lock: null };

  const html = `
    <div class="group">
      <h3>${L('المخرج الفني', 'Art director')}</h3>
      <p class="small-note">${L('اكتب فكرتك، واختار الفريم والإضاءة والزاوية والمزاج — اللوحة بتكتب البريف كامل بالإنجليزي (عدسة · مسافة · مفتاح وريم وفيل بنسبهم · الزاوية · البالِت · الخلفية) وتغذّي بيه التوليد. مفيش سيرفر ولا مفتاح في الخطوة دي.', 'Write your idea, pick the frame, light, angle and mood — the panel writes the whole brief in English (lens · distance · key, rim and fill with their ratios · angle · palette · backdrop) and feeds it to generation. No server and no key in this step.')}</p>
      <label class="small-note" for="ad-idea">${L('الفكرة (بالمصري عادي)', 'The idea (Arabic is fine)')}</label>
      <textarea class="text" id="ad-idea" rows="2" style="width:100%" placeholder="${L('مثال: لاعب كورة واقف في الاستاد بعد المباراة', 'e.g. a footballer standing in the stadium after the match')}"></textarea>
      <label class="small-note" for="ad-subject">${L('الموضوع بالإنجليزي (للتوليد)', 'The subject in English (for generation)')}</label>
      <input type="text" class="text" id="ad-subject" style="width:100%" placeholder="${L('footballer in a red kit, sweat on his face', 'footballer in a red kit, sweat on his face')}">
      <div class="row wrap" style="gap:8px;margin-top:10px">
        <label class="small-note">${L('الفريم', 'Frame')}<select class="text" id="ad-frame">${opts(FRAMES, 'close')}</select></label>
        <label class="small-note">${L('الإضاءة', 'Light')}<select class="text" id="ad-light">${opts(LIGHTS, 'rimfill')}</select></label>
        <label class="small-note">${L('الزاوية', 'Angle')}<select class="text" id="ad-angle">${opts(ANGLES, 'eye')}</select></label>
        <label class="small-note">${L('المزاج', 'Mood')}<select class="text" id="ad-mood">${opts(MOODS, 'sports')}</select></label>
        <label class="small-note">${L('المقاس', 'Ratio')}<select class="text" id="ad-ratio">${RATIOS.map((r) => `<option${r === '4:5' ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
        <label class="small-note">${L('مساحة فاضية', 'Empty space')}<select class="text" id="ad-space">${opts(SPACES, 'none')}</select></label>
      </div>
      <div class="row wrap" style="gap:8px;margin-top:10px;align-items:center">
        <button class="btn primary" id="ad-build" type="button">${L('اكتب البريف', 'Write the brief')}</button>
        <button class="btn" id="ad-generate" type="button">${L('ولّد الصورة', 'Generate the picture')}</button>
      </div>
      <div class="small-note" id="ad-note" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${L('مراجع الشخص (٢–٣ صور)', 'The person, from 2–3 pictures')}</h3>
      <p class="small-note">${L('حمّل صورتين أو تلاتة لنفس الشخص. الصور بتتقري على جهازك — مش بتترفع لأي حتة، و**مش بتروح للمولّد** (المولّد المجاني بياخد كلام بس). اللي بيروح هو القياس: لون الجلد بالهيكس واختلافه بين الصور، والوش بيتقفل بالأرقام دي في أول البرومبت.', 'Load two or three pictures of the same person. They are measured on your device — never uploaded, and never sent to the generator (the free provider takes text only). What goes in is the measurement: the skin tone as a hex and how far the pictures disagree, and the face is locked with those numbers at the top of the prompt.')}</p>
      <div class="row wrap" style="gap:8px;margin-top:8px;align-items:center">
        <button class="btn" id="ad-ref" type="button">${L('اختار صور الشخص', 'Choose the pictures')}</button>
        <input type="file" id="ad-ref-file" accept="image/*" multiple hidden>
        <span class="small-note" id="ad-ref-note">${L('من غير صور، البريف بيكتب الشخص من الوصف بس.', 'Without pictures the brief writes the person from the description only.')}</span>
      </div>
      <div id="ad-ref-list" style="margin-top:8px"></div>
      <div class="small-note" id="ad-ref-lock"></div>
    </div>
    <div class="group" id="ad-brief-wrap" hidden>
      <h3>${L('البريف بالتفصيل', 'The brief, field by field')}</h3>
      <div id="ad-fields"></div>
    </div>
    <div class="group" id="ad-prompt-wrap" hidden>
      <h3>${L('البرومبت اللي بيتولّد بيه', 'The prompt it generates from')}</h3>
      <textarea class="text" id="ad-prompt" rows="5" style="width:100%" dir="ltr"></textarea>
      <div class="small-note" id="ad-prompt-note"></div>
    </div>
    <div class="group" id="ad-img-wrap" hidden>
      <h3>${L('الصورة', 'The picture')}</h3>
      <div id="ad-preview"></div>
    </div>`;

  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  const bind = (root) => {
    const note = root.querySelector('#ad-note');
    const fieldsBox = root.querySelector('#ad-fields');
    const promptBox = root.querySelector('#ad-prompt');
    const promptNote = root.querySelector('#ad-prompt-note');
    const preview = root.querySelector('#ad-preview');
    const briefWrap = root.querySelector('#ad-brief-wrap');
    const promptWrap = root.querySelector('#ad-prompt-wrap');
    const imgWrap = root.querySelector('#ad-img-wrap');
    const genBtn = root.querySelector('#ad-generate');

    const read = () => ({
      idea: root.querySelector('#ad-idea').value,
      subject: root.querySelector('#ad-subject').value,
      frame: root.querySelector('#ad-frame').value,
      light: root.querySelector('#ad-light').value,
      angle: root.querySelector('#ad-angle').value,
      mood: root.querySelector('#ad-mood').value,
      space: root.querySelector('#ad-space').value,
      ratio: root.querySelector('#ad-ratio').value
    });

    const build = () => {
      const input = read();
      const r = direct(input);
      if (!r.ok) { note.textContent = r.message_ar; return null; }
      state.built = r;
      fieldsBox.innerHTML = r.fields.map((f) => `
        <div class="row wrap" style="gap:8px;padding:6px 0;border-bottom:1px solid var(--line);align-items:flex-start">
          <b style="flex:0 0 130px">${esc(f.ar)}</b>
          <span class="small-note" style="flex:1 1 220px;min-width:0" dir="ltr">${esc(f.en)}</span>
        </div>`).join('');
      briefWrap.hidden = false;
      // The builder owns the provider's limits and its measured numbers; the director only fills sections.
      const sections = { ...r.sections };
      // The lock goes first, before the style: a model reads the start of the prompt most strongly, and
      // Mahmoud's own order puts FACE & SKIN LOCK before anything else.
      if (state.lock && state.lock.lock) sections.style = `${state.lock.lock} · ${sections.style}`;
      const built = buildImagePrompt({ idea: input.subject || input.idea, sections, aspect: input.ratio, precision: true, provider: 'worker-flux' });
      promptWrap.hidden = false;
      if (built.ok) {
        state.prompt = built.prompt;
        promptBox.value = built.prompt;
        promptNote.textContent = L(`${built.chars} حرف · الحد ${built.maxChars} · ${built.aspect.width}×${built.aspect.height}`, `${built.chars} chars · limit ${built.maxChars} · ${built.aspect.width}×${built.aspect.height}`);
      } else {
        // The builder refuses an idea it cannot translate; the brief is still worth showing, and the fix
        // is one field away, so say which field and keep the English brief on screen.
        const english = Object.values(r.sections).filter(Boolean).join('. ');
        state.prompt = english;
        promptBox.value = english;
        promptNote.textContent = L(`${built.message_ar} البريف الإنجليزي موجود فوق — اكتب «الموضوع بالإنجليزي» عشان التوليد.`, `${built.message_ar} The English brief is above — fill in the English subject for generation.`);
      }
      note.textContent = L(`البريف جاهز: ${r.words} كلمة.`, `Brief ready: ${r.words} words.`);
      return r;
    };

    const refNote = root.querySelector('#ad-ref-note');
    const refList = root.querySelector('#ad-ref-list');
    const refLock = root.querySelector('#ad-ref-lock');
    const refBtn = root.querySelector('#ad-ref');
    const refFile = root.querySelector('#ad-ref-file');

    const paintRefs = () => {
      if (!state.refs.length) { refList.innerHTML = ''; refLock.textContent = ''; return; }
      refList.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:6px">${state.refs.map((m, i) => `<span class="chip" style="cursor:default;display:inline-flex;width:auto;font-size:11px;padding:1px 7px;margin:0">${L('صورة', 'Photo')} ${i + 1} · ${skinTone(m.measure) || L('مفيش لون جلد', 'no skin tone')} · ${m.ratio || ''}</span>`).join('')}</div>`;
      const lock = lockFromReferences(state.refs.map((m) => m.measure));
      state.lock = lock.ok ? lock : null;
      refLock.textContent = lockSummary(lock) + (lock.notes && lock.notes.length ? ` — ${lock.notes.map((n) => n.ar).join(' · ')}` : '');
    };

    refBtn.addEventListener('click', () => refFile.click());
    refFile.addEventListener('change', async () => {
      const files = [...(refFile.files || [])].slice(0, 3);
      if (!files.length) return;
      refNote.textContent = L('بيتقري…', 'Measuring…');
      const out = [];
      for (const file of files) {
        try {
          const bitmap = await createImageBitmap(file);
          const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
          const w = Math.max(1, Math.round(bitmap.width * scale));
          const h = Math.max(1, Math.round(bitmap.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(bitmap, 0, 0, w, h);
          const data = ctx.getImageData(0, 0, w, h);
          const m = measureImage({ data: data.data, width: w, height: h });
          out.push({ measure: m, ratio: `${bitmap.width}×${bitmap.height}` });
        } catch (e) { /* a picture the browser cannot decode is skipped, and the count below says so */ }
      }
      state.refs = out;
      refNote.textContent = out.length === files.length
        ? L(`${out.length} صور اتقاست`, `${out.length} pictures measured`)
        : L(`اتقريت ${out.length} من ${files.length} — فيه صورة مش مقروءة`, `Read ${out.length} of ${files.length} — one picture could not be read`);
      paintRefs();
    });

    root.querySelector('#ad-build').addEventListener('click', build);

    genBtn.addEventListener('click', async () => {
      const prompt = (promptBox.value || '').trim();
      if (!prompt) { note.textContent = L('اكتب البريف الأول.', 'Write the brief first.'); return; }
      genBtn.disabled = true;
      note.textContent = L('بيولّد… (ممكن ياخد ثواني)', 'Generating… (this can take a few seconds)');
      const input = read();
      const genSections = { ...((state.built || {}).sections || {}) };
      if (state.lock && state.lock.lock && genSections.style) genSections.style = `${state.lock.lock} · ${genSections.style}`;
      const built = buildImagePrompt({ idea: input.subject || input.idea, sections: genSections, aspect: input.ratio, precision: true, provider: 'worker-flux' });
      const a = built.ok ? built.aspect : { width: 1024, height: 1024 };
      const r = await generateImage(prompt, { width: a.width, height: a.height, provider: 'worker' });
      genBtn.disabled = false;
      if (!r.ok) {
        note.textContent = r.reason === 'permissionDenied'
          ? L('إرسال البرومبت لمولّد الصور مقفول في «صلاحيات الـAI».', 'Sending the prompt to the image generator is off in AI permissions.')
          : r.message || L(`التوليد فشل: ${r.reason}`, `Generation failed: ${r.reason}`);
        return;
      }
      state.image = r.dataUrl;
      imgWrap.hidden = false;
      preview.innerHTML = `<img alt="${L('صورة مولّدة', 'Generated image')}" src="${r.dataUrl}" style="max-width:100%;border-radius:10px">`;
      const layer = store.doc ? store.addImageLayer(r.dataUrl, r.width, r.height, L('مخرج فني', 'Art directed')) : null;
      note.textContent = `${L('تم', 'Done')} — ${Math.round(r.bytes / 1024)}KB · ${r.width}×${r.height}${r.ms ? ` · ${(r.ms / 1000).toFixed(1)} ${L('ثانية', 's')}` : ''}${layer ? L(' · اتضافت كطبقة ✓', ' · added as a layer ✓') : ''}`;
    });
  };

  return { title: L('المخرج الفني', 'Art director'), html, bind };
}
