// OCR panel — extract the Arabic text sitting in the open layer and drop it back as a real
// text layer. Everything runs on the device (vendor/tesseract), so nothing leaves the browser.
import { t, getLang } from '../../core/i18n.js';
import { recognizeImage, recognizeImageTiled, recognizeAuto, ocrSupported } from '../../engines/ocr-engine.js';
import { layerBitmap } from '../../engines/render-engine.js';

const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

// The panel rebuilds after every run, so the last result lives outside the render.
const LAST = { text: '', confidence: 0, ms: 0, layerId: '' };

export function ocrSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const layer = store.active;
  const ready = ocrSupported();
  const hasLayer = !!layer;
  const supported = hasLayer && layer.type !== 'group';

  const html = `
    <div class="group">
      <h3>${t('ocrPanel')}</h3>
      ${hasLayer ? `<p class="small-note">${L('الطبقة المفتوحة', 'Open layer')}: <b>${esc(layer.name)}</b> · ${layer.w}×${layer.h}</p>`
        : `<p class="small-note">${L('افتح طبقة الأول (صورة أو نص أو شكل) وبعدين اضغط استخرج.', 'Open a layer first (image, text or shape), then extract.')}</p>`}
      ${!ready ? `<p class="small-note">${L('المتصفح ده مش بيدعم WebAssembly.', 'This browser does not support WebAssembly.')}</p>` : ''}
      <!-- The result line sits directly under the actions and above the text box: on a 390px phone the
           panel is taller than the screen, and a result below five full-width buttons is a result the
           user has to scroll to find (seen in the 31 Dec screenshot). -->
      <!-- The reader shipped with the Arabic recogniser only. A Latin word read with an Arabic model
           comes back as noise, so the panel says which language it reads instead of letting the
           person discover it in the output. -->
      <p class="small-note" id="ocr-lang-note">${L('القارئ بيقرا عربي وإنجليزي، وبيختار اللغة لوحده: بيقرا بالعربي الأول، ولو النتيجة شكلها غلط بيجرّب الإنجليزي وياخد الأصح.', 'The reader handles Arabic and English and picks the language itself: it reads Arabic first and, when the result looks wrong, reads again in English and keeps the better one.')}</p>
      <p class="small-note" id="ocr-status" style="min-height:18px;color:#ffd9a0">${LAST.ms ? `${L('آخر مرة', 'Last run')}: ${LAST.ms}ms · ${L('ثقة', 'confidence')} ${LAST.confidence}%` : ''}</p>
      <div class="row" style="gap:6px;margin-top:6px">
        <button class="dock-btn primary grow" id="ocr-run" ${ready && supported ? '' : 'disabled'}>${t('ocrRun')}</button>
        <button class="dock-btn grow" id="ocr-run-tiles" ${ready && supported ? '' : 'disabled'} title="${L('بيقسّم التصميم لبلوكات — بيقرا النص الصغير اللي بيضيع في القراءة الواحدة', 'Reads the design in tiles — finds the small text a single pass loses')}">${L('اقرا التصميم كله', 'Read the whole design')}</button>
        <button class="dock-btn grow" id="ocr-pick" ${ready ? '' : 'disabled'} title="${L('استخرج من صورة مرفوعة', 'Extract from an image')}">${L('من صورة', 'From image')}</button>
      </div>
      <div class="row" style="gap:6px;margin-top:6px">
        <button class="dock-btn grow" id="ocr-copy" ${LAST.text ? '' : 'disabled'}>${t('ocrCopy')}</button>
        <button class="dock-btn grow" id="ocr-layer" ${LAST.text ? '' : 'disabled'}>${t('ocrAsLayer')}</button>
      </div>
      <input type="file" id="ocr-file" accept="image/*" hidden>
      <p class="small-note" style="margin-top:6px">${L('بيشتغل على الجهاز — مفيش مفتاح ولا سيرفر ولا صورة بتطلع من المتصفح.', 'Runs on the device - no key, no server, and no image leaves the browser.')} ${L('الصفحة المستقلة', 'Standalone')}: <a href="ocr.html" target="_blank" rel="noopener">ocr.html</a></p>
    </div>
    <div class="group">
      <textarea id="ocr-text" class="text" rows="9" style="width:100%;font-size:13px;line-height:1.9" spellcheck="false"
        placeholder="${L('النص المستخرج هيظهر هنا…', 'The extracted text appears here…')}">${esc(LAST.text)}</textarea>
    </div>`;

  const bind = (root) => {
    const host = root || document;
    const status = host.querySelector('#ocr-status');
    const textEl = host.querySelector('#ocr-text');
    const copyBtn = host.querySelector('#ocr-copy');
    const layerBtn = host.querySelector('#ocr-layer');

    host.querySelector('#ocr-run')?.addEventListener('click', async () => {
      const target = store.active;
      if (!target) return;
      const bmp = layerBitmap(target);
      if (!bmp || typeof bmp.toDataURL !== 'function') {
        status.textContent = L('مقدرتش أقرا الطبقة دي.', 'Could not read this layer.');
        return;
      }
      const btn = host.querySelector('#ocr-run');
      btn.disabled = true;
      status.textContent = L('بيشتغل…', 'Working…');
      try {
        const res = await recognizeAuto(bmp.toDataURL('image/png'), {
          onProgress: (p) => { status.textContent = `${p.status}${p.progress != null ? ' · ' + Math.round(p.progress * 100) + '%' : ''}`; }
        });
        if (!res.ok) { status.textContent = L('فشل: ', 'Failed: ') + res.reason; return; }
        LAST.text = res.text;
        LAST.confidence = res.confidence;
        LAST.ms = res.ms;
        LAST.layerId = target.id;
        textEl.value = res.text;
        copyBtn.disabled = !res.text;
        layerBtn.disabled = !res.text;
        const words = res.text.split(/\s+/).filter(Boolean).length;
        status.textContent = `${res.ms}ms · ${L('ثقة', 'confidence')} ${res.confidence}% · ${words} ${L('كلمة', 'words')}`;
      } catch (err) {
        status.textContent = L('فشل: ', 'Failed: ') + String(err && err.message || err).slice(0, 100);
      } finally {
        btn.disabled = false;
      }
    });

    // A photo the user has on the phone but has not added to the design: OCR it without
    // touching the canvas. The result still lands through the same box and the same button.
    // The tiled read: the whole design, cut into overlapping blocks. In one pass a 120px headline
    // swallows a 22px line; in blocks both come back (measured: e2e388 — 188ms, 3 tiles).
    host.querySelector('#ocr-run-tiles')?.addEventListener('click', async () => {
      const tilesBtn = host.querySelector('#ocr-run-tiles');
      tilesBtn.disabled = true;
      status.textContent = L('بيقرا التصميم بلوكات…', 'Reading the design in tiles…');
      try {
        const cv = document.createElement('canvas');
        cv.width = store.doc.width; cv.height = store.doc.height;
        const ctx = cv.getContext('2d');
        const { renderDocument } = await import('../../engines/render-engine.js');
        renderDocument(store.doc, ctx, { scale: 1, withBackground: true });
        const res = await recognizeImageTiled(cv.toDataURL('image/png'), {
          lang: 'ara', rows: 2, cols: 2,
          // A cold first read is over a second: say which block is being read instead of going quiet.
          onProgress: (p) => {
            if (p && p.tile) status.textContent = `${L('بقرا التصميم… بلوك', 'Reading the design… tile')} ${p.tile} ${L('من', 'of')} ${p.tiles}`;
          }
        });
        if (!res.ok) { status.textContent = L('فشل: ', 'Failed: ') + res.reason; return; }
        LAST.text = res.text; LAST.confidence = res.confidence; LAST.ms = res.ms;
        textEl.value = res.text;
        copyBtn.disabled = !res.text;
        layerBtn.disabled = !res.text;
        const wordCount = res.text.split(/\s+/).filter(Boolean).length;
        // The same words carry their boxes, so the design measurement runs on real line boxes rather
        // than on a guess made from pixels.
        let measured = '';
        try {
          const { lineBoxes, measureFlat } = await import('../../engines/design-metrics.js');
          const boxes = lineBoxes(res.words || []);
          if (boxes.length) {
            const rep = measureFlat({ width: cv.width, height: cv.height, boxes });
            LAST.lines = boxes.length;
            LAST.warnings = rep.warnings;
            measured = ` · ${boxes.length} ${L('سطر مقاس', 'measured lines')} · ${rep.warnings} ${L('تحذير', 'warnings')}`;
          }
        } catch { /* the read is still useful without the measurement */ }
        status.textContent = `${res.ms}ms · ${L('ثقة', 'confidence')} ${res.confidence}% · ${wordCount} ${L('كلمة', 'words')} · ${res.tiles} ${L('بلوك', 'tiles')}${measured}`;
      } catch (err) {
        status.textContent = L('فشل: ', 'Failed: ') + String((err && err.message) || err).slice(0, 100);
      } finally {
        tilesBtn.disabled = false;
      }
    });

    const pickBtn = host.querySelector('#ocr-pick');
    const fileInput = host.querySelector('#ocr-file');
    pickBtn?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      const dataUrl = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result || ''));
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      pickBtn.disabled = true;
      status.textContent = L('بيشتغل…', 'Working…');
      try {
        const res = await recognizeAuto(dataUrl, {
          onProgress: (p) => { status.textContent = `${p.status}${p.progress != null ? ' · ' + Math.round(p.progress * 100) + '%' : ''}`; }
        });
        if (!res.ok) { status.textContent = L('فشل: ', 'Failed: ') + res.reason; return; }
        LAST.text = res.text;
        LAST.confidence = res.confidence;
        LAST.ms = res.ms;
        LAST.layerId = '';
        textEl.value = res.text;
        copyBtn.disabled = !res.text;
        layerBtn.disabled = !res.text;
        const words = res.text.split(/\s+/).filter(Boolean).length;
        status.textContent = `${file.name} · ${res.ms}ms · ${L('ثقة', 'confidence')} ${res.confidence}% · ${words} ${L('كلمة', 'words')}`;
      } catch (err) {
        status.textContent = L('فشل: ', 'Failed: ') + String(err && err.message || err).slice(0, 100);
      } finally {
        pickBtn.disabled = false;
      }
    });

    copyBtn?.addEventListener('click', async () => {
      const value = textEl.value;
      try { await navigator.clipboard.writeText(value); status.textContent = L('اتنسخ ✓', 'Copied ✓'); }
      catch (err) { textEl.select(); document.execCommand?.('copy'); status.textContent = L('اتنسخ (بالطريقة القديمة)', 'Copied (fallback)'); }
    });

    layerBtn?.addEventListener('click', () => {
      const text = textEl.value.trim();
      if (!text) return;
      const doc = store.doc;
      const w = Math.max(120, Math.min((doc?.width || 1080) - 80, 900));
      const added = store.addLayer('text', {
        text,
        w,
        x: Math.round(((doc?.width || 1080) - w) / 2),
        y: Math.round((doc?.height || 1080) * 0.12)
      });
      if (!added) { status.textContent = L('مقدرتش أضيف الطبقة.', 'Could not add the layer.'); return; }
      store.bus.emit('toast', 'ocrLayerAdded');
      handlers.refresh?.();
    });
  };

  return { html, bind };
}
