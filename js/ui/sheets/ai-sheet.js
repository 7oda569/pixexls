// AI panel — image generation with no key (Pollinations) and an optional
// OpenAI-compatible endpoint for text. Nothing is sent anywhere until you press a button.
import { dims } from '../../core/dims.js';
import { getLang } from '../../core/i18n.js';
import { readSettings, writeSettings, clearKey, generateImage, cooldownLeft, hasKey, FREE_COOLDOWN_MS, serverStatus } from '../../engines/ai-engine.js';
import { notify } from '../../engines/notify-engine.js';
import { DESIGN_TYPES } from '../../engines/prompt-engine.js';
import { imageMessage, shrinkImage, dataUrlBytes } from '../../engines/ai-vision.js';
import { callAI } from '../../engines/ai-router.js';

const state = { size: 1024, width: 0, height: 0, seed: 0, negative: '', lastImage: null, lastPrompt: '', fromBuilder: false, design: '', titleLayer: null };

// The prompt builder hands its result straight to this panel: same prompt, same ratio,
// same seed, same negative — so "generate" is one click after "build".
export function presetAiPrompt({ prompt = '', width = 0, height = 0, seed = 0, negative = '', design = '' } = {}) {
  state.lastPrompt = String(prompt || '');
  state.width = Math.round(width) || 0;
  state.height = Math.round(height) || 0;
  state.seed = seed || 0;
  state.negative = String(negative || '');
  state.fromBuilder = true;
  state.design = String(design || '');
  state.size = state.width && state.height ? Math.max(state.width, state.height) : 1024;
  return { ...state };
}

// Where the design type said the text goes. A generated picture cannot render Arabic text
// properly, so the honest path is the one a designer already uses: a clean image with room
// left, then real text as a layer the editor can edit.
// White text on a light photo is unreadable. Sample the picture under the headline area and
// pick the colour that actually reads — the same judgement a designer makes by eye.
export async function titleColorFor(src, area, imageBox) {
  try {
    const img = new Image();
    img.src = src;
    if (img.decode) await img.decode(); else await new Promise((res) => { img.onload = res; img.onerror = res; });
    const natW = img.naturalWidth || 1;
    const natH = img.naturalHeight || 1;
    // Overlap between the headline box and the picture, in document coordinates.
    const x0 = Math.max(area.x, imageBox.x), y0 = Math.max(area.y, imageBox.y);
    const x1 = Math.min(area.x + area.w, imageBox.x + imageBox.w);
    const y1 = Math.min(area.y + area.h, imageBox.y + imageBox.h);
    if (x1 <= x0 || y1 <= y0) return '#ffffff';
    const canvas = document.createElement('canvas');
    canvas.width = 48; canvas.height = 48;
    const ctx = canvas.getContext('2d');
    const sx = ((x0 - imageBox.x) / imageBox.w) * natW;
    const sy = ((y0 - imageBox.y) / imageBox.h) * natH;
    const sw = Math.max(1, ((x1 - x0) / imageBox.w) * natW);
    const sh = Math.max(1, ((y1 - y0) / imageBox.h) * natH);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    }
    const mean = sum / (data.length / 4);
    // Dark text wins on anything that is not clearly dark: on a mid-tone wall white text has
    // the worse contrast, and the wall behind a headline is usually mid or light.
    return mean > 0.45 ? '#141414' : '#ffffff';
  } catch (err) {
    return '#ffffff';
  }
}

export function titleArea(designId, doc) {
  const pad = Math.round(Math.min(doc.width, doc.height) * 0.06);
  const wide = doc.width - pad * 2;
  const size = Math.max(18, Math.round(doc.width * 0.07));
  const h = Math.round(size * 2.4);
  switch (designId) {
    case 'story': return { x: pad, y: doc.height - pad - h, w: wide, h, size };
    case 'banner': return { x: pad, y: Math.round((doc.height - h) / 2), w: Math.round(doc.width * 0.44), h, size };
    case 'product': return { x: pad, y: doc.height - pad - h, w: wide, h, size };
    case 'thumb': return { x: pad, y: pad, w: Math.round(doc.width * 0.5), h, size };
    case 'post':
    default: return { x: pad, y: pad, w: wide, h, size };
  }
}

export function aiSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const s = readSettings();
  const keyState = hasKey() ? L('مفتاح محفوظ على الجهاز ده', 'A key is saved on this device') : L('مفيش مفتاح — التوليد المجاني شغال', 'No key — free generation works');
  const html = `
    <div class="group">
      <h3>${L('وصّف تصميمك بالذكاء', 'Describe your design with AI')}</h3>
      <p class="small-note">${L('بيبعت التصميم اللي قدامك كصورة (مصغّرة لـ٧٦٨px) لموديل رؤية، ويرجع نقد مختصر. الصورة مش بتتحفظ في أي مكان.', 'Sends the design in front of you as a picture (shrunk to 768px) to a vision model and comes back with a short critique. The picture is not stored anywhere.')}</p>
      <div class="row wrap" style="gap:6px">
        <button class="btn" id="ai-look">${L('شوف التصميم وعلّق', 'Look at the design')}</button>
        <span class="small-note" id="ai-look-note"></span>
      </div>
      <p class="small-note" id="ai-look-answer" style="white-space:pre-wrap"></p>
    </div>
    <div class="group">
      <h3>${L('توليد صورة بدون مفتاح', 'Generate an image, no key')}</h3>
      <p class="small-note">${L('بيستخدم Pollinations مجانًا. الحد الحقيقي: صورة واحدة كل ٤٥ ثانية لكل شبكة — لو استعجلت، البرنامج هيقولك استنى كام ثانية بدل ما يفشل بصمت.', 'Uses Pollinations for free. Real limit: one image every 45 seconds per network — if you rush it, the editor tells you how long to wait instead of failing silently.')}</p>
      <textarea id="ai-prompt" class="text" rows="3" style="width:100%;direction:ltr" placeholder="a cup of coffee on a wooden table, warm light">${state.lastPrompt}</textarea>
      ${state.fromBuilder && state.width ? `<p class="small-note" id="ai-from-builder">${L(`جاي من باني البرومبت — نفس المقاس ${dims(state.width, state.height)} ونفس النيجاتيف.`, `From the prompt builder — same size ${dims(state.width, state.height)} and the same negative prompt.`)}</p>` : ''}
      <div class="row wrap" style="gap:4px;margin-top:6px">
        ${[512, 768, 1024].map((n) => `<button class="chip ${state.size === n ? 'on' : ''}" data-size="${n}">${dims(n, n)}</button>`).join('')}
      </div>
      <div class="row wrap" style="margin-top:6px">
        <button class="btn primary" id="ai-gen">${L('ولّد صورة', 'Generate')}</button>
        <button class="btn" id="ai-add" hidden>${L('أضف للتصميم', 'Add to the design')}</button>
        <button class="btn" id="ai-title" hidden>${L('ضيف عنوان على المساحة الفاضية', 'Add a headline in the empty space')}</button>
        <button class="btn" id="ai-download" hidden>${L('نزّل الصورة', 'Download the image')}</button>
        <button class="btn" id="ai-cover" hidden>${L('خليها خلفية كاملة', 'Fill the canvas with it')}</button>
        <button class="btn" id="ai-debrand" hidden>${L('اقص علامة Pollinations', 'Crop the Pollinations mark')}</button>
      </div>
      <div class="row" id="ai-headline-row" hidden style="margin-top:6px">
        <input type="text" class="text" id="ai-headline" style="flex:1;background:#221e1b;border:1px solid #332c26;border-radius:9px;padding:7px 8px;color:inherit" placeholder="${L('اكتب العنوان هنا — بيتكتب على التصميم فورًا', 'Type the headline here — it lands on the design as you type')}">
      </div>
      <p class="small-note" id="ai-note">${keyState}</p>
      <p class="small-note">${L('الصور المجانية بتيجي بعلامة صغيرة من Pollinations في الركن — «اقص علامة Pollinations» بيشيلها.', 'Free images carry a small Pollinations mark in the corner — “Crop the Pollinations mark” removes it.')}</p>
      <div id="ai-preview" style="margin-top:8px"></div>
    </div>
    <div class="group">
      <h3>${L('إعدادات المزوّد', 'Provider settings')}</h3>
      <p class="small-note">${L('المفتاح بيتخزن على جهازك بس (localStorage). الموقع عمومي، فمفيش مفتاح جوه الكود — ولو مسحت بيانات المتصفح المفتاح بيروح.', 'The key is stored on your device only (localStorage). The site is public, so no key lives in the code — clearing browser data removes it.')}</p>
      <div class="row wrap" style="gap:6px">
        <select class="text" id="ai-mode" style="min-width:220px">
          <option value="free" ${s.mode === 'free' ? 'selected' : ''}>${L('مجاني بدون مفتاح (Pollinations)', 'Free, no key (Pollinations)')}</option>
          <option value="openai" ${s.mode === 'openai' ? 'selected' : ''}>${L('endpoint متوافق مع OpenAI', 'OpenAI-compatible endpoint')}</option>
          <option value="proxy" ${s.mode === 'proxy' ? 'selected' : ''}>${L('سيرفر Pixexls (المفتاح على السوبابيز)', 'Pixexls server (key on Supabase)')}</option>
        </select>
        <button class="btn" id="ai-server-check">${L('اسأل السيرفر', 'Ask the server')}</button>
      </div>
      <p class="small-note" id="ai-server-note">${L('في وضع السيرفر المفتاح بيقعد في Supabase Secrets ومابيوصلش للمتصفح خالص. اسأل السيرفر يقولك المفتاح متظبط ولا لأ.', 'In server mode the key lives in Supabase Secrets and never reaches the browser. Ask the server whether a key is set.')}</p>
      <div class="row" style="margin-top:6px"><input type="text" class="text" id="ai-endpoint" style="flex:1;direction:ltr;background:#221e1b;border:1px solid #332c26;border-radius:9px;padding:7px 8px;color:inherit" placeholder="https://api.example.com/v1" value="${s.endpoint || ''}"></div>
      <div class="row" style="margin-top:6px;gap:6px">
        <input type="text" class="text" id="ai-model" style="flex:1;direction:ltr;background:#221e1b;border:1px solid #332c26;border-radius:9px;padding:7px 8px;color:inherit" placeholder="${L('اسم الموديل', 'model name')}" value="${s.model || ''}">
        <input type="password" class="text" id="ai-key" style="flex:1;direction:ltr;background:#221e1b;border:1px solid #332c26;border-radius:9px;padding:7px 8px;color:inherit" placeholder="${L('المفتاح (اختياري)', 'API key (optional)')}" value="${s.key || ''}">
      </div>
      <div class="row wrap" style="margin-top:6px">
        <button class="btn" id="ai-save">${L('حفظ على الجهاز', 'Save on this device')}</button>
        <button class="btn" id="ai-clear">${L('امسح المفتاح', 'Clear the key')}</button>
      </div>
    </div>`;

  const bind = (root) => {
    const look = root.querySelector('#ai-look');
    const lookNote = root.querySelector('#ai-look-note');
    const lookAnswer = root.querySelector('#ai-look-answer');
    look?.addEventListener('click', async () => {
      if (!store || !store.doc) return;
      look.disabled = true;
      if (lookAnswer) lookAnswer.textContent = '';
      try {
        const { flatten } = await import('../../engines/export-engine.js');
        const cv = flatten(store.doc, { opaque: true, scale: Math.min(1, 900 / Math.max(1, store.doc.width)) });
        const raw = cv.toDataURL('image/png');
        const small = await shrinkImage(raw, { maxSide: 768, quality: 0.8 });
        if (lookNote) lookNote.textContent = `${Math.round(dataUrlBytes(small) / 1024)} KB · ${L('بيبعت…', 'sending…')}`;
        const msg = imageMessage(L('وصّف التصميم ده بالعربي في ٥ سطور: النوع، الألوان، التكوين، النص العربي لو موجود، وأهم نقطة تحتاج تحسين.', 'Describe this design in five lines: the type, the colours, the composition, the Arabic text if any, and the single most important thing to improve.'), [small]);
        const r = await callAI([msg], { cap: 'vision' });
        if (r.ok) {
          if (lookAnswer) lookAnswer.textContent = r.text;
          if (lookNote) lookNote.textContent = `${r.name} · ${r.model} · ${r.ms}ms`;
        } else {
          // Say exactly why nothing answered: no key, no usable provider, or the provider refused.
          const reasons = (r.tried || []).map((t) => `${t.provider}: ${t.skipped || t.why || 'failed'}`).slice(0, 3).join(' · ');
          if (lookNote) lookNote.textContent = L(`مفيش موديل رؤية متاح دلوقتي${reasons ? ' — ' + reasons : ''}`, `No vision model available right now${reasons ? ' — ' + reasons : ''}`);
        }
      } catch (err) {
        if (lookNote) lookNote.textContent = L(`فشل: ${String((err && err.message) || err)}`, `Failed: ${String((err && err.message) || err)}`);
      } finally {
        look.disabled = false;
      }
    });
    const note = root.querySelector('#ai-note');
    const preview = root.querySelector('#ai-preview');
    const addBtn = root.querySelector('#ai-add');
    const titleBtn = root.querySelector('#ai-title');
    const dlBtn = root.querySelector('#ai-download');
    const coverBtn = root.querySelector('#ai-cover');
    const debrandBtn = root.querySelector('#ai-debrand');
    const genBtn = root.querySelector('#ai-gen');

    root.querySelectorAll('[data-size]').forEach((btn) => btn.addEventListener('click', () => {
      state.size = Number(btn.dataset.size);
      root.querySelectorAll('[data-size]').forEach((b) => b.classList.toggle('on', b === btn));
    }));

    const countdown = () => {
      const left = cooldownLeft();
      if (left <= 0) return;
      if (note) note.textContent = L(`استنى ${Math.ceil(left / 1000)} ثانية — الحد صورة كل ٤٥ ثانية.`, `Wait ${Math.ceil(left / 1000)}s — the limit is one image per 45s.`);
      setTimeout(() => { if (note && /استنى|Wait/.test(note.textContent)) { if (cooldownLeft() > 0) countdown(); else note.textContent = L('جاهز تاني.', 'Ready again.'); } }, 1000);
    };

    genBtn?.addEventListener('click', async () => {
      const prompt = root.querySelector('#ai-prompt').value.trim();
      if (!prompt) { if (note) note.textContent = L('اكتب وصف الأول.', 'Write a prompt first.'); return; }
      genBtn.disabled = true;
      if (note) note.textContent = L('بيولّد… (ممكن ياخد ثواني)', 'Generating… (this can take a few seconds)');
      const r = await generateImage(prompt, {
        width: state.width || state.size,
        height: state.height || state.size,
        seed: state.seed || 0,
        negative: state.negative || ''
      });
      genBtn.disabled = false;
      if (r.ok) {
        state.lastImage = r.dataUrl;
        state.lastPrompt = prompt;
        if (preview) preview.innerHTML = `<img alt="AI" src="${r.dataUrl}" style="max-width:100%;border-radius:10px">`;
        if (addBtn) addBtn.hidden = false;
        if (titleBtn && state.fromBuilder && state.design) titleBtn.hidden = false;
        if (dlBtn) dlBtn.hidden = false;
        if (coverBtn) coverBtn.hidden = false;
        if (debrandBtn) debrandBtn.hidden = false;
        if (note) note.textContent = L(`تم — ${Math.round(r.bytes / 1024)}KB · ${dims(r.width, r.height)}`, `Done — ${Math.round(r.bytes / 1024)}KB · ${dims(r.width, r.height)}`);
        notify(L('الصورة جاهزة', 'Your image is ready'), prompt.slice(0, 80), { tag: 'ai-image' });
        return;
      }
      if (r.reason === 'rateLimited') {
        if (note) note.textContent = L(`الحد المجاني: صورة كل ٤٥ ثانية (${Math.ceil((r.retryAfterMs || FREE_COOLDOWN_MS) / 1000)} ثانية).`, `Free limit: one image per 45s (${Math.ceil((r.retryAfterMs || FREE_COOLDOWN_MS) / 1000)}s).`);
        countdown();
        return;
      }
      if (r.reason === 'permissionDenied') {
        // The permission panel is where it is switched on; say so instead of showing a raw code.
        if (note) note.textContent = L('إرسال البرومبت لمولّد الصور مقفول في «صلاحيات الـAI» — افتحها لو عايز التوليد يشتغل.', 'Sending the prompt to the image generator is off in AI permissions — open it to allow generation.');
        return;
      }
      if (note) note.textContent = r.reason === 'network'
        ? L('مفيش اتصال بالسيرفر — جرّب تاني.', 'Could not reach the server — try again.')
        : L(`التوليد فشل: ${r.reason}`, `Generation failed: ${r.reason}`);
    });

    addBtn?.addEventListener('click', () => {
      if (!state.lastImage || !store.doc) return;
      const layer = store.addImageLayer(state.lastImage, state.width || state.size, state.height || state.size, L('صورة مولّدة', 'Generated image'));
      if (note) note.textContent = L('اتضافت كطبقة في التصميم ✓', 'Added as a layer ✓');
      if (layer) store.bus.emit('layer:selected', layer.id);
    });

    debrandBtn?.addEventListener('click', () => {
      const r = store.cropWatermarkBand();
      if (note) note.textContent = r.ok
        ? L('اتقص شريط العلامة من تحت — الصورة اتكبّرت شوية عشان تغطي مكانه.', 'The stamped strip is cropped away — the picture grew slightly to cover it.')
        : L('مفيش صورة مختارة اقص منها العلامة.', 'No picture is selected to crop.');
    });

    coverBtn?.addEventListener('click', () => {
      const r = store.coverLayer();
      if (note) note.textContent = r.ok
        ? L('الصورة بقت خلفية كاملة للتصميم.', 'The picture now fills the canvas.')
        : L('مفيش صورة مختارة تغطي التصميم.', 'No picture is selected to fill the canvas.');
    });

    dlBtn?.addEventListener('click', () => {
      if (!state.lastImage) return;
      const a = document.createElement('a');
      a.href = state.lastImage;
      a.download = `pixexls-ai-${Date.now()}.jpg`;
      a.click();
      if (note) note.textContent = L('الصورة اتنزّلت.', 'The image was downloaded.');
    });

    titleBtn?.addEventListener('click', async () => {
      if (!store.doc) return;
      const area = titleArea(state.design, store.doc);
      // The picture sits centred in the document; sample under the headline before choosing
      // the colour so the text is legible on the actual photo.
      const imgLayer = [...store.doc.layers].reverse().find((l) => l.type === 'raster' && l.ops?.some((o) => o.type === 'image'));
      const imgOp = imgLayer?.ops?.find((o) => o.type === 'image');
      // The picture is drawn at layer.x + op.x with the op's own size — after "fill the canvas"
      // the op is bigger than the layer box, so the layer box alone would sample the wrong spot.
      const box = imgLayer && imgOp
        ? { x: imgLayer.x + (imgOp.x || 0), y: imgLayer.y + (imgOp.y || 0), w: imgOp.w || imgLayer.w, h: imgOp.h || imgLayer.h }
        : { x: 0, y: 0, w: store.doc.width, h: store.doc.height };
      const color = state.lastImage ? await titleColorFor(state.lastImage, area, box) : '#ffffff';
      const layer = store.addLayer('text', {
        text: L('عنوانك هنا', 'Your headline'),
        x: area.x,
        y: area.y,
        w: area.w,
        h: area.h,
        size: area.size,
        color,
        align: 'center',
        direction: L('rtl', 'ltr')
      });
      if (layer) {
        state.titleLayer = layer.id;
        const row = root.querySelector('#ai-headline-row');
        const field = root.querySelector('#ai-headline');
        if (row) row.hidden = false;
        if (field) { field.value = ''; field.focus(); }
        if (note) note.textContent = L('العنوان اتحط — اكتبه فوق وبيتكتب على التصميم فورًا.', 'The headline is placed — type it above and it lands on the design as you go.');
        store.bus.emit('layer:selected', layer.id);
      }
    });

    root.querySelector('#ai-headline')?.addEventListener('input', (ev) => {
      const value = String(ev.target.value || '');
      if (!state.titleLayer) return;
      // Coalesced so a whole headline is one undo step, not one per keystroke.
      store.updateLayer(state.titleLayer, { text: value || L('عنوانك هنا', 'Your headline') }, { label: 'headline', coalesce: true });
    });

    const serverNote = root.querySelector('#ai-server-note');
    root.querySelector('#ai-server-check')?.addEventListener('click', async () => {
      if (serverNote) serverNote.textContent = L('بنسأل السيرفر…', 'asking the server…');
      const st = await serverStatus();
      if (!serverNote) return;
      if (!st.ok) {
        serverNote.textContent = st.reason === 'network'
          ? L('مش قادر أوصل للسيرفر — اتأكد من النت.', 'Could not reach the server — check the connection.')
          : L(`السيرفر مش متاح (${st.reason}).`, `The server is not available (${st.reason}).`);
        return;
      }
      serverNote.textContent = st.configured
        ? L(`المفتاح متظبط على السيرفر ✓ · الموديل: ${st.model || 'افتراضي'} · المزوّد: ${st.provider || '—'} · الحد ${st.limitPerHour || 0} طلب/ساعة`, `The server has a key ✓ · model: ${st.model || 'default'} · provider: ${st.provider || '—'} · limit ${st.limitPerHour || 0}/hour`)
        : L('السيرفر شغال بس مفيش مفتاح متظبط فيه — لازم يتضاف في Supabase Secrets باسم AI_API_KEY.', 'The server is up but has no key set — add AI_API_KEY in Supabase Secrets.');
    });

    root.querySelector('#ai-save')?.addEventListener('click', () => {
      writeSettings({
        mode: root.querySelector('#ai-mode').value,
        endpoint: root.querySelector('#ai-endpoint').value.trim(),
        model: root.querySelector('#ai-model').value.trim(),
        key: root.querySelector('#ai-key').value.trim()
      });
      if (note) note.textContent = L('اتحفظ على الجهاز ده ✓', 'Saved on this device ✓');
    });

    root.querySelector('#ai-clear')?.addEventListener('click', () => {
      clearKey();
      const k = root.querySelector('#ai-key');
      if (k) k.value = '';
      if (note) note.textContent = L('المفتاح اتمسح.', 'The key was cleared.');
    });
  };

  return { title: L('مساعد AI', 'AI assistant'), html, bind };
}
