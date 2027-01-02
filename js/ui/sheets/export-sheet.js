// Export panel — every format the editor can really write, in one place.
import { safeFileName } from '../../engines/export-engine.js';
import { t, getLang } from '../../core/i18n.js';
import { layersInBands } from '../../engines/safe-zones.js';
import { readSignature, saveSignature, clearSignature, trimToInk, strokesToCanvas, CORNERS, placeBox, stampBox } from '../../engines/signature-engine.js';

function outSize(doc, scale, withBleed) {
  const b = withBleed ? bleedVal(doc) : 0;
  const w = Math.round((doc?.width || 0) * scale) + b * 2 * scale;
  const h = Math.round((doc?.height || 0) * scale) + b * 2 * scale;
  return b > 0 ? `${w}×${h} (+bleed ${b})` : `${w}×${h}`;
}

function bleedVal(doc) {
  const b = doc?.bleed || {};
  return Math.max(0, Math.min(400, Number(b.top) || 0));
}

export function exportSheet(store, handlers) {
  const opts = (handlers.exportOpts && handlers.exportOpts()) || { scale: 1, transparent: false };
  const W = store.doc?.width || 0;
  const H = store.doc?.height || 0;
  const html = `
    <div class="group">
      <h3>${t('exportSize')}</h3>
      <div class="seg" id="ex-scale-row">
        ${[1, 2, 3].map((k) => `<button class="${opts.scale === k ? 'on' : ''}" data-ex-scale="${k}">${k}×</button>`).join('')}
      </div>
      <div class="row"><span class="lbl">${t('exportPixels')}</span><span class="grow"></span>
        <b id="ex-size">${outSize(store.doc, opts.scale, opts.bleed)}</b>
      </div>
      <label class="row" style="gap:8px;align-items:center">
        <input type="checkbox" id="ex-transparent" ${opts.transparent ? 'checked' : ''}>
        <span class="lbl">${t('exportTransparent')}</span>
      </label>
      ${(() => {
        const zone = store.safeZone;
        if (!zone) return '';
        const hit = layersInBands(store.doc, zone);
        if (!hit.length) return `<p class="small-note" id="ex-zone-ok">✅ مفيش طبقة تحت أشرطة «${zone.name}».</p>`;
        const names = hit.slice(0, 4).map((h) => h.name).join(' · ');
        return `<p class="small-note" id="ex-zone-warn" style="color:#ff9db8">⚠️ ${hit.length} ${hit.length === 1 ? 'طبقة' : 'طبقات'} تحت أشرطة «${zone.name}»: ${names}${hit.length > 4 ? ' …' : ''} — المنصة ممكن تغطيها.</p>`;
      })()}
      <p class="small-note">${t('exportTransparentHint')}</p>
      <div class="row" style="gap:8px;margin-top:10px;align-items:center">
        <span class="lbl">هوامش الطباعة (bleed)</span>
        <input type="number" id="ex-bleed-val" min="0" max="400" step="1" value="${bleedVal(store.doc)}" style="width:76px">
        <span class="small-note" style="margin:0">px من كل ناحية</span>
      </div>
      <label class="row" style="gap:6px;margin-top:6px">
        <input type="checkbox" id="ex-bleed" ${opts.bleed && bleedVal(store.doc) > 0 ? 'checked' : ''} ${bleedVal(store.doc) > 0 ? '' : 'disabled'}>
        <span class="lbl" id="ex-bleed-lbl">${bleedVal(store.doc) > 0 ? 'صدّر مع الـbleed' : 'اكتب رقم فوق الأول علشان تشغّله'}</span>
      </label>
      <p class="small-note">المستند بيفضل بمقاسه، والصورة بتكبر بالهوامش دي وبتتعبّى بلون الخلفية — للطباعة اللي بتتقص.</p>
    </div>
    <div class="group">
      <h3>${t('exportPng')} · ${t('exportJpg')}</h3>
      <div class="row wrap">
        <button class="btn primary" id="ex-png">${t('exportPng')}</button>
        <button class="btn" id="ex-jpg">${t('exportJpg')}</button>
        <button class="btn" id="ex-webp" title="${getLang() === 'ar' ? 'WebP: أصغر من JPG بنفس الجودة وبدعم شفافية' : 'WebP: smaller than JPG at the same quality, and it keeps transparency'}">WebP</button>
        <button class="btn" id="ex-copy-image" title="${t('copyImageHint')}">${t('copyImage')}</button>
      </div>
      <div class="row"><span class="lbl">${getLang() === 'ar' ? 'جودة JPG وWebP وPDF (30-100)' : 'JPG, WebP and PDF quality (30-100)'}</span><span class="grow"></span>
        <input type="number" class="num" id="ex-jpg-q" value="92" min="30" max="100">
      </div>
    </div>
    <div class="group">
      <p class="small-note" id="ex-self-contained">${getLang() === 'ar'
        ? 'ملف المشروع بيضمّن كل الصور جوّاه — مفيش ربط بمسار خارجي، فمفيش صورة بتضيع لو اتنقلت من مكانها. الثمن إن الملف بيكبر مع كل صورة.'
        : 'A project file carries every picture inside it — nothing is linked to an outside path, so nothing goes missing when a file moves. The cost is that the file grows with every picture.'}</p>
      <h3>${t('exportPsd')} · ${t('exportSvg')} · ${t('exportPdf')}</h3>
      <div class="row wrap">
        <button class="btn" id="ex-psd">${t('exportPsd')}</button>
        <button class="btn" id="ex-photopea" title="${getLang() === 'ar' ? 'يفتح التصميم جوه Photopea في المتصفح — من غير رفع ولا حساب' : 'Opens the design inside Photopea in the browser — no upload, no account'}">${t('photopeaMenu')}</button>
        <label class="small-note" style="display:flex;gap:6px;align-items:center;margin-top:6px">
          <input type="checkbox" id="ex-psd-zip" checked>
          ${t('psdCompressed')}
        </label>
        <button class="btn" id="ex-svg">${t('exportSvg')}</button>
        <button class="btn" id="ex-pdf">${t('exportPdf')}</button>
        <button class="btn" id="ex-pdf-cmyk" title="${getLang() === 'ar' ? 'PDF للطباعة: الصورة بـDeviceCMYK مش RGB — تحويل حسابي، مش بروفايل مطبعة' : 'Print PDF: the image is DeviceCMYK, not RGB — arithmetic conversion, not a press profile'}">PDF للطباعة (CMYK)</button>
        <button class="btn" id="ex-pdf-text" title="${getLang() === 'ar' ? 'النص في الـPDF يبقى خط متجه قابل للتحديد والبحث — بخط Amiri المضمّن. أول مرة ممكن ياخد لحد ثانية وهو بيحمّل الخط والشيبّر، وبعدها فوري' : 'Text in the PDF stays vector and selectable, set in the embedded Amiri. The first use can take up to a second while the font and shaper load; after that it is immediate'}">PDF نص متجه</button>
        <button class="btn" id="ex-mp4" title="${getLang() === 'ar' ? 'MP4 حقيقي (H.264) من الخط الزمني — بيتعمل على الجهاز، صفر تحميل' : 'Real MP4 (H.264) from the timeline — encoded on this device, zero download'}">MP4 فيديو</button>
        <select class="text" id="ex-mp4-size" title="${getLang() === 'ar' ? 'مقاس الفيديو — ٧٢٠ مناسب للمشاركة، ١٠٨٠ ملف أكبر بكتير' : 'Video size — 720 is the sharing size, 1080 makes a much bigger file'}">
          <option value="720" selected>720 · ${getLang() === 'ar' ? 'للمشاركة' : 'sharing'}</option>
          <option value="1080">1080 · ${getLang() === 'ar' ? 'جودة أعلى' : 'higher quality'}</option>
        </select>
      </div>
      <div id="ex-pf-block"></div>
      <label class="row" style="gap:6px;margin-top:8px">
        <input type="checkbox" id="ex-marks" ${opts.marks ? 'checked' : ''}>
        <span class="lbl">علامات قص في الـPDF (١٠ مم زيادة لو مفيش bleed)</span>
      </label>
      ${(store.pageCount ? store.pageCount() : 1) > 1 ? `<label class="row" style="gap:6px;margin-top:6px">
        <input type="checkbox" id="ex-all-pages" ${opts.allPages ? 'checked' : ''}>
        <span class="lbl">كل الصفحات في PDF واحد (${store.pageCount()} صفحة)</span>
      </label>
      <label class="row" style="gap:6px;margin-top:6px">
        <input type="text" id="ex-page-range" value="${opts.pageRange || ''}" placeholder="كل الصفحات" style="width:120px">
        <span class="lbl">مدى الصفحات في الـPDF — مثال: 2-3 أو 1,4 (فاضي = الكل)</span>
      </label>
      <p class="small-note" id="ex-range-info"></p>` : ''}
      ${(store.pageCount ? store.pageCount() : 1) > 1 ? `<div class="row wrap" style="margin-top:8px">
        <button class="btn" id="ex-pages-zip">${getLang() === 'ar' ? `تصدير الصفحات ZIP (${store.pageCount()} صور — بيحترم المدى)` : `Export pages as ZIP (${store.pageCount()} images — follows the range)`}</button>
        <label class="row" style="gap:6px"><input type="checkbox" id="ex-zip-pdf" ${opts.zipPdf ? 'checked' : ''}><span class="lbl">${getLang() === 'ar' ? 'ضيف PDF بنفس الصفحات جوّا الأرشيف' : 'Add a PDF of the same pages inside the archive'}</span></label>
      </div>` : ''}
      <div class="field" style="margin-top:10px"><span class="lbl">${getLang() === 'ar' ? 'علامة مائية على الصادر (اختياري)' : 'Watermark on the export (optional)'}</span>
        <input type="text" id="ex-wm-text" maxlength="40" placeholder="${getLang() === 'ar' ? 'مثال: مسودة — مش للنشر' : 'e.g. Draft — do not publish'}" value="${(opts.watermark && opts.watermark.text) || ''}">
      </div>
      <div class="row wrap" style="gap:8px">
        <label class="small-note">${getLang() === 'ar' ? 'الشفافية' : 'Opacity'} <span id="ex-wm-opacity-label">${Math.round(((opts.watermark && opts.watermark.opacity) || 0.14) * 100)}%</span></label>
        <input type="range" id="ex-wm-opacity" min="5" max="60" step="1" value="${Math.round(((opts.watermark && opts.watermark.opacity) || 0.14) * 100)}" style="max-width:160px">
        <label class="small-note">${getLang() === 'ar' ? 'الحجم' : 'Size'} <span id="ex-wm-size-label">${Math.round(((opts.watermark && opts.watermark.size) || 0.05) * 100)}%</span></label>
        <input type="range" id="ex-wm-size" min="3" max="20" step="1" value="${Math.round(((opts.watermark && opts.watermark.size) || 0.05) * 100)}" style="max-width:160px">
      </div>
      <p class="small-note">${getLang() === 'ar'
        ? 'بتتحرق في الملفات الصادرة (PNG/JPG/PDF/ZIP) — التصميم المحفوظ ما بيتغيّرش. سيبها فاضية لو مش عايزها.'
        : 'Burned into the exported files (PNG/JPG/PDF/ZIP); the saved design stays clean. Leave it empty for none.'}</p>
      <p class="small-note">${t('exportHint')}</p>
      ${(store.doc?.layers || []).some((l) => l.type === 'video') ? `<p class="small-note" style="color:#d9b48a">${getLang() === 'ar'
        ? 'في التصميم طبقة فيديو: التصدير هنا (PNG/JPG/PDF) بياخد فريم واحد — البوستر أو الفريم الحالي. الحركة بتتصدّر من لوحة «كليب فيديو في التصميم» (فيديو أو GIF).'
        : 'This design has a video layer: the export here (PNG/JPG/PDF) carries a single frame. Export the motion from the video clip panel (video or GIF).'}</p>` : ''}
    </div>
    <div class="group">
      <h3>${getLang() === 'ar' ? 'توقيع على الـPDF' : 'Signature on the PDF'}</h3>
      <p class="small-note">${getLang() === 'ar'
        ? 'توقيع مرئي بيتحط على الصفحة وقت التصدير — مش توقيع رقمي مشفّر بشهادة (ده حاجة تانية ومحتاجة شهادة). ارسم توقيعك هنا مرة واحدة، وكل PDF بعد كده بيتحط لوحده.'
        : 'A visible signature drawn onto the page at export time — not a cryptographic signature with a certificate. Draw it once here and every PDF carries it.'}</p>
      <canvas id="ex-sign-pad" width="520" height="200" style="width:100%;max-width:520px;height:auto;background:#141110;border:1px solid var(--line);border-radius:10px;touch-action:none"></canvas>
      <div class="row wrap" style="margin-top:6px">
        <button class="btn" id="ex-sign-clear">${getLang() === 'ar' ? 'امسح الرسم' : 'Clear the drawing'}</button>
        <button class="btn" id="ex-sign-save">${getLang() === 'ar' ? 'احفظ التوقيع' : 'Save the signature'}</button>
      </div>
      <label class="small-note">${getLang() === 'ar' ? 'الاسم اللي بيتكتب تحت التوقيع' : 'Name under the signature'}</label>
      <input class="input" id="ex-sign-name" type="text" maxlength="60">
      <label class="small-note">${getLang() === 'ar' ? 'مكان التوقيع' : 'Where it goes'}</label>
      <select id="ex-sign-corner" class="input">
        <option value="bottom-right">${getLang() === 'ar' ? 'تحت يمين' : 'bottom right'}</option>
        <option value="bottom-left">${getLang() === 'ar' ? 'تحت شمال' : 'bottom left'}</option>
        <option value="top-right">${getLang() === 'ar' ? 'فوق يمين' : 'top right'}</option>
        <option value="top-left">${getLang() === 'ar' ? 'فوق شمال' : 'top left'}</option>
      </select>
      <label class="small-note">${getLang() === 'ar' ? 'على أي صفحة؟' : 'On which page?'}</label>
      <select id="ex-sign-pages" class="input">
        <option value="all">${getLang() === 'ar' ? 'كل الصفحات' : 'every page'}</option>
        <option value="last">${getLang() === 'ar' ? 'آخر صفحة بس' : 'last page only'}</option>
        <option value="first">${getLang() === 'ar' ? 'أول صفحة بس' : 'first page only'}</option>
      </select>
      <label class="small-note">${getLang() === 'ar' ? 'أو اسحب التوقيع لمكانه على الصفحة' : 'Or drag the signature where you want it'}</label>
      <canvas id="ex-sign-preview" width="260" height="260" style="width:100%;max-width:260px;height:auto;background:#fff;border:1px solid var(--line);border-radius:8px;touch-action:none;cursor:grab"></canvas>
      <p class="small-note">${getLang() === 'ar' ? 'المكان المسحوب بيلغي اختيار الركن.' : 'A dragged spot overrides the corner choice.'}</p>
      <label class="small-note">${getLang() === 'ar' ? 'حجم التوقيع' : 'Signature size'}</label>
      <input type="range" id="ex-sign-size" min="12" max="40" step="2" value="22" style="width:100%">
      <label class="row" style="gap:6px;margin-top:6px">
        <input type="checkbox" id="ex-sign-use">
        <span class="lbl">${getLang() === 'ar' ? 'حط التوقيع في الـPDF' : 'Stamp it on the PDF'}</span>
      </label>
      <p class="small-note" id="ex-sign-note"></p>
    </div>
    <div class="group">
      <h3>${t('saveProjectFile')}</h3>
      <div class="row wrap">
        <button class="btn" id="ex-project">${t('saveProjectFile')}</button>
      </div>
      <p class="small-note">${t('projectFileHint')}</p>
    </div>`;

  function bind(root) {
    const state = { scale: opts.scale, transparent: opts.transparent, bleed: !!opts.bleed, marks: !!opts.marks, allPages: !!opts.allPages, pageRange: opts.pageRange || '', zipPdf: !!opts.zipPdf, watermark: opts.watermark ? { ...opts.watermark } : { text: '', opacity: 0.14, size: 0.05 }, signature: opts.signature || null };
    const push = () => { if (handlers.setExportOpts) handlers.setExportOpts({ ...state }); };
    // ---- signature pad: draw once, saved on the device, stamped onto every exported PDF ----
    const pad = root.querySelector('#ex-sign-pad');
    const signName = root.querySelector('#ex-sign-name');
    const signCorner = root.querySelector('#ex-sign-corner');
    const signUse = root.querySelector('#ex-sign-use');
    const signNote = root.querySelector('#ex-sign-note');
    const arSign = getLang() === 'ar';
    if (pad) {
      const ctx = pad.getContext('2d');
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#f2ece4';
      let strokes = [];
      let current = null;
      let dirty = false;
      const paintSaved = () => {
        const saved = readSignature();
        ctx.clearRect(0, 0, pad.width, pad.height);
        strokes = [];
        dirty = false;
        if (!saved) { signNote.textContent = arSign ? 'مفيش توقيع محفوظ لسه' : 'no saved signature yet'; return; }
        signName.value = saved.name || '';
        // Show the saved signature on a sheet of paper, the way it will print — dark ink on white.
        ctx.fillStyle = '#f7f4ef';
        ctx.fillRect(0, 0, pad.width, pad.height);
        const img = new Image();
        img.onload = () => {
          const scale = Math.min((pad.width - 16) / img.width, (pad.height - 16) / img.height, 1);
          ctx.drawImage(img, 8, 8, img.width * scale, img.height * scale);
        };
        img.src = saved.dataUrl;
        signNote.textContent = arSign ? 'توقيع محفوظ — تقدر ترسم غيره وتحفظ' : 'saved signature — draw a new one to replace it';
      };
      const point = (ev) => {
        const box = pad.getBoundingClientRect();
        return { x: ((ev.clientX - box.left) / box.width) * pad.width, y: ((ev.clientY - box.top) / box.height) * pad.height };
      };
      pad.addEventListener('pointerdown', (ev) => {
        try { if (pad.setPointerCapture) pad.setPointerCapture(ev.pointerId); } catch (_) { /* synthetic events have no live pointer */ }
        current = [point(ev)];
        strokes.push(current);
        dirty = true;
      });
      pad.addEventListener('pointermove', (ev) => {
        if (!current) return;
        const pt = point(ev);
        const last = current[current.length - 1];
        current.push(pt);
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      });
      const stopDraw = () => { current = null; };
      pad.addEventListener('pointerup', stopDraw);
      pad.addEventListener('pointercancel', stopDraw);
      root.querySelector('#ex-sign-clear').addEventListener('click', () => {
        ctx.clearRect(0, 0, pad.width, pad.height);
        strokes = [];
        dirty = true;
        clearSignature();
        state.signature = null;
        if (signUse) signUse.checked = false;
        push();
        signNote.textContent = arSign ? 'اتمسح' : 'cleared';
      });
      root.querySelector('#ex-sign-save').addEventListener('click', () => {
        let dataUrl = null;
        if (dirty && strokes.length) {
          const drawn = strokesToCanvas(strokes, pad.width, pad.height);
          const tight = trimToInk(drawn);
          dataUrl = (tight.ok ? tight.canvas : drawn).toDataURL('image/png');
        } else {
          const saved = readSignature();
          dataUrl = saved ? saved.dataUrl : null;
        }
        if (!dataUrl) { signNote.textContent = arSign ? 'ارسم توقيعك الأول' : 'draw the signature first'; return; }
        const out = saveSignature({ dataUrl, name: signName.value });
        signNote.textContent = out.ok ? (arSign ? 'اتحفظ على الجهاز' : 'saved on this device') : (arSign ? 'مقدرتش أحفظ' : 'could not save');
        if (out.ok && signUse && signUse.checked) {
          state.signature = { dataUrl, name: signName.value, corner: signCorner.value, ratio: 0.22, date: new Date().toLocaleDateString('en-CA') };
          push();
        }
      });
      // ---- page preview: drag the signature to any spot, stored as a fraction of the page ----
      const preview = root.querySelector('#ex-sign-preview');
      const previewBox = { x: 0, y: 0, w: 0, h: 0 };
      let dragOffset = null;
      const docRatio = (store.doc?.height || 1) / (store.doc?.width || 1);
      if (preview) {
        preview.height = Math.round(260 * docRatio);
        const ctx2 = preview.getContext('2d');
        // One image element and a generation counter: an async load that finishes late must not
        // paint a ghost of the old position over the new one while the user drags.
        let previewImg = null;
        let previewGen = 0;
        const drawPreview = () => {
          const gen = ++previewGen;
          const sig = state.signature || readSignature();
          ctx2.fillStyle = '#fbf8f4';
          ctx2.fillRect(0, 0, preview.width, preview.height);
          if (!sig || !sig.dataUrl) return;
          const box = (state.signature && state.signature.x != null)
            ? placeBox(preview.width, preview.height, { x: state.signature.x, y: state.signature.y, ratio: state.signature.ratio || 0.22 })
            : stampBox(preview.width, preview.height, state.signature?.corner || 'bottom-right', state.signature?.ratio || 0.22);
          previewBox.x = box.x; previewBox.y = box.y; previewBox.w = box.w; previewBox.h = box.h;
          const paint = (img) => {
            if (gen !== previewGen) return;
            const scale = Math.min(box.w / img.width, box.h / img.height);
            ctx2.drawImage(img, box.x, box.y, img.width * scale, img.height * scale);
            ctx2.strokeStyle = 'rgba(0,0,0,0.18)';
            ctx2.strokeRect(box.x, box.y, box.w, box.h);
          };
          if (previewImg && previewImg.src === sig.dataUrl && previewImg.complete) { paint(previewImg); return; }
          const img = new Image();
          img.onload = () => { previewImg = img; paint(img); };
          img.src = sig.dataUrl;
        };
        const localPoint = (ev) => {
          const r = preview.getBoundingClientRect();
          return { x: ((ev.clientX - r.left) / r.width) * preview.width, y: ((ev.clientY - r.top) / r.height) * preview.height };
        };
        preview.addEventListener('pointerdown', (ev) => {
          const pt = localPoint(ev);
          if (pt.x >= previewBox.x && pt.x <= previewBox.x + previewBox.w && pt.y >= previewBox.y && pt.y <= previewBox.y + previewBox.h) {
            dragOffset = { dx: pt.x - previewBox.x, dy: pt.y - previewBox.y };
            try { if (preview.setPointerCapture) preview.setPointerCapture(ev.pointerId); } catch (_) { /* synthetic events have no live pointer */ }
          }
        });
        preview.addEventListener('pointermove', (ev) => {
          if (!dragOffset) return;
          const pt = localPoint(ev);
          const nx = Math.max(0, Math.min(1, (pt.x - dragOffset.dx) / preview.width));
          const ny = Math.max(0, Math.min(1, (pt.y - dragOffset.dy) / preview.height));
          const saved = readSignature();
          if (!saved) return;
          state.signature = {
            dataUrl: saved.dataUrl,
            name: signName.value || saved.name,
            corner: signCorner.value,
            pages: signPages ? signPages.value : 'all',
            ratio: signSize ? Number(signSize.value) / 100 : 0.22,
            date: new Date().toLocaleDateString('en-CA'),
            x: Math.round(nx * 1000) / 1000,
            y: Math.round(ny * 1000) / 1000
          };
          if (signUse) signUse.checked = true;
          drawPreview();
          push();
        });
        const endDrag = () => { dragOffset = null; };
        preview.addEventListener('pointerup', endDrag);
        preview.addEventListener('pointercancel', endDrag);
        root.__drawSignPreview = drawPreview;
        drawPreview();
      }

      const syncUse = () => {
        const saved = readSignature();
        if (signUse.checked) {
          if (!saved) {
            signUse.checked = false;
            signNote.textContent = arSign ? 'مفيش توقيع محفوظ — ارسم واحفظ' : 'no saved signature — draw and save one';
            state.signature = null;
            push();
            return;
          }
          state.signature = {
            dataUrl: saved.dataUrl,
            name: signName.value || saved.name,
            corner: signCorner.value,
            pages: signPages ? signPages.value : 'all',
            ratio: signSize ? Number(signSize.value) / 100 : 0.22,
            date: new Date().toLocaleDateString('en-CA')
          };
          signNote.textContent = arSign ? 'التوقيع هيتحط على كل صفحة في الـPDF' : 'the signature goes on every PDF page';
        } else {
          state.signature = null;
        }
        push();
        if (root.__drawSignPreview) root.__drawSignPreview();
      };
      if (signUse) signUse.addEventListener('change', syncUse);
      const signPages = root.querySelector('#ex-sign-pages');
      const signSize = root.querySelector('#ex-sign-size');
      if (signCorner) signCorner.addEventListener('change', () => {
        if (!state.signature) return;
        const { x, y, ...rest } = state.signature;
        state.signature = { ...rest, corner: signCorner.value };
        push();
        if (root.__drawSignPreview) root.__drawSignPreview();
      });
      if (signPages) signPages.addEventListener('change', () => { if (state.signature) { state.signature = { ...state.signature, pages: signPages.value }; push(); } });
      if (signSize) signSize.addEventListener('input', () => { if (state.signature) { state.signature = { ...state.signature, ratio: Number(signSize.value) / 100 }; push(); } });
      if (signName) signName.addEventListener('input', () => { if (state.signature) { state.signature = { ...state.signature, name: signName.value }; push(); } });
      paintSaved();
      if (opts.signature && signUse) { signUse.checked = true; syncUse(); }
    }

    root.querySelectorAll('[data-ex-scale]').forEach((b) => b.addEventListener('click', () => {
      state.scale = Number(b.dataset.exScale) || 1;
      root.querySelectorAll('[data-ex-scale]').forEach((x) => x.classList.toggle('on', x === b));
      const size = root.querySelector('#ex-size');
      if (size) size.textContent = outSize(store.doc, state.scale, state.bleed);
      push();
    }));
    const bl = root.querySelector('#ex-bleed');
    const sizeEl = () => root.querySelector('#ex-size');
    if (bl) bl.addEventListener('change', () => { state.bleed = bl.checked; if (sizeEl()) sizeEl().textContent = outSize(store.doc, state.scale, state.bleed); if (handlers.setExportOpts) handlers.setExportOpts({ ...state }); });
    const blv = root.querySelector('#ex-bleed-val');
    if (blv) blv.addEventListener('change', () => {
      const v = Math.max(0, Math.min(400, Math.round(Number(blv.value) || 0)));
      blv.value = v;
      store.setBleed({ top: v, right: v, bottom: v, left: v });
      if (bl) { bl.disabled = v === 0; bl.checked = v > 0; state.bleed = v > 0; }
      const lbl = root.querySelector('#ex-bleed-lbl');
      if (lbl) lbl.textContent = v > 0 ? 'صدّر مع الـbleed' : 'اكتب رقم فوق الأول علشان تشغّله';
      if (sizeEl()) sizeEl().textContent = outSize(store.doc, state.scale, state.bleed);
      if (handlers.setExportOpts) handlers.setExportOpts({ ...state });
    });
    const ap = root.querySelector('#ex-all-pages');
    if (ap) ap.addEventListener('change', () => { state.allPages = ap.checked; push(); });
    const wmText = root.querySelector('#ex-wm-text');
    const wmOpacity = root.querySelector('#ex-wm-opacity');
    const wmLabel = root.querySelector('#ex-wm-opacity-label');
    const wmSize = root.querySelector('#ex-wm-size');
    const wmSizeLabel = root.querySelector('#ex-wm-size-label');
    const pushWatermark = () => {
      const text = (wmText?.value || '').trim();
      state.watermark = {
        ...(state.watermark || {}),
        text,
        opacity: (Number(wmOpacity?.value) || 14) / 100,
        size: (Number(wmSize?.value) || 5) / 100
      };
      if (wmLabel && wmOpacity) wmLabel.textContent = `${wmOpacity.value}%`;
      if (wmSizeLabel && wmSize) wmSizeLabel.textContent = `${wmSize.value}%`;
      push();
    };
    if (wmText) wmText.addEventListener('input', pushWatermark);
    if (wmOpacity) wmOpacity.addEventListener('input', pushWatermark);
    if (wmSize) wmSize.addEventListener('input', pushWatermark);
    const zipPdf = root.querySelector('#ex-zip-pdf');
    if (zipPdf) zipPdf.addEventListener('change', () => { state.zipPdf = zipPdf.checked; push(); });
    const pr = root.querySelector('#ex-page-range');
    const rangeInfo = root.querySelector('#ex-range-info');
    const sayRange = async () => {
      if (!rangeInfo) return;
      const total = store.pageCount ? store.pageCount() : 1;
      const raw = String(state.pageRange || '').trim();
      if (!raw) { rangeInfo.textContent = getLang() === 'ar' ? `هيتصدّر: كل الصفحات (${total})` : `Will export: every page (${total})`; return; }
      const { parsePageRange } = await import('../../engines/pdf-writer.js');
      const picked = parsePageRange(raw, total);
      rangeInfo.textContent = picked
        ? (getLang() === 'ar' ? `هيتصدّر: ${picked.length} من ${total} صفحات (${picked.map((i) => i + 1).join('، ')})` : `Will export: ${picked.length} of ${total} (${picked.map((i) => i + 1).join(', ')})`)
        : (getLang() === 'ar' ? `المدى ده مش مفهوم — هيتصدّر كل الصفحات (${total})` : `That range is not readable — every page (${total}) will export`);
    };
    if (pr) pr.addEventListener('input', () => { state.pageRange = pr.value; push(); sayRange(); });
    sayRange();
    const mk = root.querySelector('#ex-marks');
    if (mk) mk.addEventListener('change', () => { state.marks = mk.checked; push(); });
    const tr = root.querySelector('#ex-transparent');
    if (tr) tr.addEventListener('change', () => { state.transparent = tr.checked; push(); });
    push();
    root.querySelector('#ex-png').addEventListener('click', () => handlers.exportAs('png'));
    // MP4 from the export panel, not only from the timeline dock: on a phone the dock is collapsed,
    // and an export the user cannot reach is an export that does not exist.
    root.querySelector('#ex-mp4')?.addEventListener('click', async () => {
      const ar = getLang() === 'ar';
      const note = root.querySelector('#ex-mp4-note') || (() => {
        const p = document.createElement('p');
        p.className = 'small-note';
        p.id = 'ex-mp4-note';
        root.querySelector('#ex-mp4')?.after(p);
        return p;
      })();
      if (store.frames().length < 1) { note.textContent = ar ? 'محتاج إطار واحد على الأقل في الخط الزمني' : 'The timeline needs at least one frame'; return; }
      const btn = root.querySelector('#ex-mp4');
      btn.disabled = true;
      note.textContent = ar ? 'بيترمّز MP4 على الجهاز…' : 'Encoding the MP4 on this device…';
      try {
        const mod = await import('../../engines/mp4-webcodecs.js');
        if (!mod.webcodecsMp4Supported()) { note.textContent = ar ? 'المتصفح ده مش بيدعم WebCodecs' : 'This browser has no WebCodecs'; return; }
        // The size the user sees is the file size we measured, not a bitrate number: a bitrate is a
        // target in WebCodecs, not a ceiling (2 Mbps requested produced 3.8 on a real photo).
        const longSide = Number(root.querySelector('#ex-mp4-size')?.value) || 720;
        const longest = Math.max(store.doc.width || 1080, store.doc.height || 1080);
        const res = await mod.exportMp4WebCodecs(store, {
          scale: Math.min(1, longSide / Math.max(1, longest)),
          fps: 30,
          onProgress: (done, total) => { if (total) note.textContent = `${Math.min(100, Math.round((done / total) * 100))}% · ${done}/${total}`; }
        });
        if (!res.ok) { note.textContent = (ar ? 'فشل: ' : 'Failed: ') + (res.reason || ''); return; }
        const url = URL.createObjectURL(res.blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = safeFileName(store.doc.name || 'pixexls', 'mp4');
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        const seconds = Math.max(0.05, res.frames / res.fps);
        const perMinute = ((res.bytes / 1048576) * (60 / seconds)).toFixed(0);
        note.textContent = `${(res.bytes / 1048576).toFixed(1)} MB · ${res.width}×${res.height} · ${res.fps}fps · ${res.ms}ms · ${ar ? 'الدقيقة على الإعداد ده ≈' : 'per minute at this setting ≈'} ${perMinute} MB`;
      } catch (err) {
        note.textContent = (ar ? 'فشل: ' : 'Failed: ') + String((err && err.message) || err).slice(0, 80);
      } finally {
        btn.disabled = false;
      }
    });


    // Print export goes through the preflight gate (item 69). A designer will not open the preflight
    // panel before every export, so the export itself has to catch it: a font the app does not have, a
    // picture at 6dpi or a layer off the sheet stops the file and says which layer and why.
    const runPrintGate = async () => {
      const ar = getLang() === 'ar';
      const box = root.querySelector('#ex-pf-block');
      if (box) box.innerHTML = '';
      const { printGate } = await import('../../engines/preflight.js');
      const bleedPx = root.querySelector('#ex-bleed')?.checked ? Math.max(0, Number(root.querySelector('#ex-bleed-val')?.value) || 0) : 0;
      const { blocked, report } = await printGate(store.doc, { bleedPx });
      if (box && report.issues.length) {
        const head = blocked
          ? `<strong style="color:#dc2626">${ar ? 'التصدير للطباعة وقف' : 'Print export stopped'}: ${report.errors} ${ar ? 'مشكلة تمنع' : 'blocking problem(s)'}${report.warns ? ` · ${report.warns} ${ar ? 'تحذير' : 'warning(s)'}` : ''}</strong>`
          : `<strong style="color:#d97706">${ar ? 'قبل ما تطبع، خد بالك' : 'Before printing'}: ${report.warns} ${ar ? 'تحذير' : 'warning(s)'}</strong>`;
        const rows = report.issues.map((i) => `<li style="color:${i.severity === 'error' ? '#dc2626' : i.severity === 'warn' ? '#d97706' : '#9ca3af'}">${i.title}: ${i.detail}</li>`).join('');
        box.innerHTML = `<div class="group" data-pf-gate="${blocked ? 'blocked' : 'warn'}" style="border-left:4px solid ${blocked ? '#dc2626' : '#d97706'}">
          <p style="margin:0 0 6px">${head}</p>
          <p class="small-note" style="margin:0 0 6px">${ar ? 'الورق المفترض' : 'Assumed paper'} ${report.paperKey} (${report.paper.w}×${report.paper.h} ${ar ? 'مم' : 'mm'}) → ${report.ppi} ppi${report.paperMatched === false ? (ar ? ' — نسبة المستند مش نسبة أي مقاس ورق، فحسبناه على A4' : ' — the document ratio matches no paper size, so it was measured on A4') : ''}</p>
          <ul class="small-note" style="margin:0;padding-inline-start:18px">${rows}</ul>
        </div>`;
      }
      return blocked;
    };

    root.querySelector('#ex-pdf-cmyk')?.addEventListener('click', async () => {
      const ar = getLang() === 'ar';
      const btn = root.querySelector('#ex-pdf-cmyk');
      btn.disabled = true;
      const label = btn.textContent;
      btn.textContent = ar ? 'بيتصدّر…' : 'Exporting…';
      try {
        if (await runPrintGate()) {
          btn.textContent = ar ? 'اتوقف — فيه مشاكل طباعة' : 'Stopped — print problems';
          setTimeout(() => { btn.textContent = label; btn.disabled = false; }, 2500);
          return;
        }
        const { exportPdf } = await import('../../engines/export-engine.js');
        const res = await exportPdf(store.doc, 0.92, { marks: !!state.marks, allPages: !!state.allPages, pageRange: state.pageRange || '', cmyk: true });
        const url = URL.createObjectURL(res.blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = String(res.fileName || 'print.pdf').replace(/\.pdf$/i, '-cmyk.pdf');
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        handlers.toast?.(ar ? 'PDF للطباعة جاهز — CMYK' : 'Print PDF ready — CMYK');
      } catch (err) {
        handlers.toast?.((ar ? 'فشل: ' : 'Failed: ') + String((err && err.message) || err).slice(0, 60));
      } finally {
        btn.disabled = false;
        btn.textContent = label;
      }
    });

    root.querySelector('#ex-webp')?.addEventListener('click', () => {
      const q = Math.max(30, Math.min(100, Number(root.querySelector('#ex-jpg-q').value) || 92)) / 100;
      handlers.exportAs('webp', q);
    });
    root.querySelector('#ex-jpg').addEventListener('click', () => {
      const q = Math.max(30, Math.min(100, Number(root.querySelector('#ex-jpg-q').value) || 92)) / 100;
      handlers.exportAs('jpg', q);
    });
    const copyImage = root.querySelector('#ex-copy-image');
    if (copyImage) copyImage.addEventListener('click', () => {
      if (handlers.copyImage) handlers.copyImage({ scale: state.scale, transparent: state.transparent, bleed: state.bleed });
    });
    root.querySelector('#ex-psd').addEventListener('click', () => handlers.exportAs('psd', 0.92, { psdCompressed: root.querySelector('#ex-psd-zip')?.checked !== false }));
    // Same trip as the menu entry, offered where a person goes to get a file out.
    root.querySelector('#ex-photopea')?.addEventListener('click', () => handlers.openSheet?.('photopea'));
    root.querySelector('#ex-svg').addEventListener('click', () => handlers.exportAs('svg'));
    root.querySelector('#ex-pdf-text')?.addEventListener('click', () => {
      const q = Math.max(30, Math.min(100, Number(root.querySelector('#ex-jpg-q')?.value) || 92)) / 100;
      handlers.exportAs('pdf-text', q, {
        allPages: !!root.querySelector('#ex-all-pages')?.checked,
        pageRange: root.querySelector('#ex-page-range')?.value || '',
        marks: !!root.querySelector('#ex-marks')?.checked
      });
    });
    root.querySelector('#ex-pdf').addEventListener('click', () => {
      // The same quality number drives JPG and the JPEG inside the PDF — one control, both formats.
      const q = Math.max(30, Math.min(100, Number(root.querySelector('#ex-jpg-q')?.value) || 92)) / 100;
      handlers.exportAs('pdf', q);
    });
    const zipBtn = root.querySelector('#ex-pages-zip');
    if (zipBtn) zipBtn.addEventListener('click', () => {
      if (handlers.exportPagesZip) handlers.exportPagesZip(0.92, { scale: state.scale, transparent: state.transparent, bleed: state.bleed, pageRange: state.pageRange, watermark: state.watermark, includePdf: !!state.zipPdf });
    });
    root.querySelector('#ex-project').addEventListener('click', () => {
      const res = store.saveProjectFile();
      store.bus.emit('toast', res.ok ? 'projectFileSaved' : (res.reason || 'noDoc'));
    });
  }
  return { title: t('export'), html, bind };
}
