// «تصحيح الألوان» (req. 58) — measure the design's pixels, then correct the black point, the white
// point and the colour cast in one pass. The panel shows the measured numbers before and after, so
// "corrected" is a claim the user can check instead of a word they have to trust.
//
// The correction lands as one new image layer, so the original layers stay untouched and undo takes it
// back in one step.
import { getLang } from '../../core/i18n.js';
import { flatten } from '../../engines/export-engine.js';
import { measureColour, correctColour, describeCorrection } from '../../engines/colour-correct.js';

const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

export function colourCorrectSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const html = `
    <div class="group">
      <div class="row wrap">
        <button class="btn primary" id="cc-run">${L('قِس الألوان', 'Measure the colours')}</button>
        <button class="btn" id="cc-apply">${L('صحّح الألوان', 'Correct the colours')}</button>
      </div>
      <p class="small-note" id="cc-status">${L('القياس من بكسلات التصميم: نقطة الأسود ونقطة الأبيض من الهيستوجرام (٠.٥٪ و٩٩.٥٪)، والصبغة بقاعدة الرمادي (لو متوسط الصورة المفروض رمادي، القناة الأعلى هي اللي بتصبغ). مفيش موديل ومفيش تحميل ومفيش مفتاح.', 'Measured from the design pixels: black and white points from the histogram (0.5% and 99.5%), and the cast by the grey-world rule (if the average pixel should be grey, the highest channel is the one tinting). No model, no download, no key.')}</p>
    </div>
    <div class="group">
      <div class="row wrap" style="justify-content:space-between;align-items:baseline">
        <strong>${L('قوّة التصحيح', 'Correction strength')}</strong>
        <span class="small-note" id="cc-strength-label" style="font-variant-numeric:tabular-nums">100%</span>
      </div>
      <input type="range" id="cc-strength" min="0" max="100" step="5" value="100" style="width:100%" />
      <p class="small-note" id="cc-numbers"></p>
    </div>
    <div class="group" id="cc-preview-group" hidden>
      <h3 style="margin:0 0 6px">${L('قبل / بعد', 'Before / after')}</h3>
      <canvas id="cc-preview" style="display:block;margin:0 auto;max-width:100%;max-height:120px;border-radius:8px;background:#111"></canvas>
    </div>`;

  return {
    html,
    bind(root) {
      const status = root.querySelector('#cc-status');
      const numbers = root.querySelector('#cc-numbers');
      const slider = root.querySelector('#cc-strength');
      const label = root.querySelector('#cc-strength-label');
      const previewGroup = root.querySelector('#cc-preview-group');
      const preview = root.querySelector('#cc-preview');
      let measured = null;

      const readDoc = () => {
        const doc = store.doc;
        if (!doc) return null;
        const scale = Math.min(1, 1400 / Math.max(doc.width, doc.height));
        const canvas = flatten(doc, { scale, opaque: true });
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return { doc, canvas, img, scale };
      };

      const strength = () => Number(slider.value) / 100;

      const show = (res) => {
        if (!res || !res.ok) return;
        measured = res;
        const b = res.before;
        numbers.textContent = describeCorrection(res, ar);
        const castWord = b.spread > 0.05 ? (b.warm ? L('دافي (أحمر زيادة)', 'warm (red high)') : b.cool ? L('بارد (أزرق زيادة)', 'cool (blue high)') : L('صبغة', 'cast')) : L('متعادل', 'neutral');
        previewGroup.hidden = false;
        const sc = Math.min(1, 300 / Math.max(res.width, res.height));
        preview.width = Math.max(1, Math.round(res.width * sc));
        preview.height = Math.max(1, Math.round(res.height * sc));
        const pctx = preview.getContext('2d');
        const left = document.createElement('canvas');
        left.width = res.width; left.height = res.height;
        left.getContext('2d').putImageData(new ImageData(res.beforeData || new Uint8ClampedArray(res.width * res.height * 4), res.width, res.height), 0, 0);
        // Left half = original, right half = corrected, drawn side by side in one strip.
        const strip = document.createElement('canvas');
        strip.width = res.width * 2; strip.height = res.height;
        const sctx = strip.getContext('2d');
        if (res.beforeCanvas) sctx.drawImage(res.beforeCanvas, 0, 0);
        const fixed = document.createElement('canvas');
        fixed.width = res.width; fixed.height = res.height;
        fixed.getContext('2d').putImageData(new ImageData(res.data, res.width, res.height), 0, 0);
        sctx.drawImage(fixed, res.width, 0);
        pctx.drawImage(strip, 0, 0, preview.width, preview.height);
        // Label the two halves on the image itself: the strip is left = before, right = after, and an
        // RTL header alone would leave the reader guessing which side is which.
        pctx.font = `600 ${Math.max(11, Math.round(preview.height * 0.09))}px Cairo, sans-serif`;
        pctx.textAlign = 'center';
        pctx.textBaseline = 'top';
        pctx.fillStyle = 'rgba(0,0,0,.55)';
        const ty = Math.round(preview.height * 0.04);
        pctx.fillRect(preview.width * 0.02, ty, preview.width * 0.2, Math.round(preview.height * 0.12));
        pctx.fillRect(preview.width * 0.78, ty, preview.width * 0.2, Math.round(preview.height * 0.12));
        pctx.fillStyle = '#fff';
        pctx.fillText(L('قبل', 'before'), preview.width * 0.12, ty + 1);
        pctx.fillText(L('بعد', 'after'), preview.width * 0.88, ty + 1);
        void left; void esc;
        status.textContent = `${castWord} · ${L('بكسلات مقاسة', 'pixels measured')} ${b.pixels} · ${L('مقصوص', 'clipped')} ${b.clippedLow}%/${b.clippedHigh}%`;
      };

      const run = () => {
        const r = readDoc();
        if (!r) { status.textContent = L('مفيش مستند.', 'No document.'); return; }
        const res = correctColour(r.img, { strength: Number(slider.value) });
        if (!res.ok) { status.textContent = L('مفيش بكسلات.', 'No pixels.'); return; }
        res.beforeCanvas = r.canvas;
        show(res);
      };

      const apply = () => {
        const r = readDoc();
        if (!r) return;
        const t0 = Date.now();
        const res = correctColour(r.img, { strength: Number(slider.value) });
        if (!res.ok) { status.textContent = L('مفيش بكسلات.', 'No pixels.'); return; }
        const fixed = document.createElement('canvas');
        fixed.width = res.width; fixed.height = res.height;
        fixed.getContext('2d').putImageData(new ImageData(res.data, res.width, res.height), 0, 0);
        const out = document.createElement('canvas');
        out.width = r.doc.width; out.height = r.doc.height;
        const octx = out.getContext('2d');
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(fixed, 0, 0, out.width, out.height);
        // addImageLayer commits once; a second commit here would make undo a no-op.
        store.addImageLayer(out.toDataURL('image/png'), out.width, out.height, L('ألوان مصحّحة', 'corrected colours'));
        store.bus.emit('doc:changed', store.doc);
        show(res);
        // Measure the document again, from its own pixels, so the "after" numbers are the real result.
        // The new layer's bitmap decodes asynchronously, so a single immediate read can still return the
        // OLD pixels and report "design now 145/130/105 · cast 31.5%" after a correction that worked.
        // Poll until the document's own measurement actually moves, then say what it is.
        const verify = (attempt = 0) => {
          const check = readDoc();
          const after = check ? measureColour(check.img) : null;
          const moved = after && Math.abs(after.spread - res.before.spread) > 0.005;
          if (after && (moved || attempt >= 12)) {
            status.textContent = `${L('اتطبّق', 'applied')} ${Math.round(strength() * 100)}% · ${L('التصميم دلوقتي', 'design now')} ${after.mean.map((v) => Math.round(v)).join('/')} · ${L('الصبغة', 'cast')} ${(after.spread * 100).toFixed(1)}% · ${Date.now() - t0}ms`;
            return;
          }
          status.textContent = L('بأتحقق من التصميم…', 'checking the design…');
          setTimeout(() => verify(attempt + 1), 150);
        };
        verify();
      };

      slider.addEventListener('input', () => {
        label.textContent = `${slider.value}%`;
        run();
      });
      root.querySelector('#cc-run')?.addEventListener('click', run);
      root.querySelector('#cc-apply')?.addEventListener('click', apply);
      setTimeout(run, 60);
    }
  };
}
