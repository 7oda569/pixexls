// Color adjustments panel — brightness/contrast, saturation, hue, Levels and a real Curves editor.
// Everything is non-destructive: values live on the layer, the pixels are re-rendered from them.
import { t, getLang } from '../../core/i18n.js';
import { slider, bindSlider, bindDesc } from '../ui-kit.js';
import { describeControl } from '../../engines/retouch-units.js';
import { buildCurveLUT, isIdentity } from '../../engines/color-engine.js';
import { histogramFromImageData, crushWithLevels, sourceForHistogram } from '../../engines/histogram.js';

const L = (a, e) => (getLang() === 'ar' ? a : e);

export function adjustSheet(store) {
  const layer = store.active;
  if (!layer) return { title: t('adjustments'), html: `<p class="small-note">${t('noLayer')}</p>`, bind: () => {} };
  const a = layer.adjust || {};
  const lv = a.levels || { inBlack: 0, inWhite: 255, gamma: 1, outBlack: 0, outWhite: 255 };
  const html = `
    <div class="group">
      <h3>${t('adjustments')}</h3>
      ${slider({ desc: '', id: 'adj-brightness', label: t('brightness'), value: a.brightness || 0, min: -100, max: 100 })}
      ${slider({ desc: '', id: 'adj-contrast', label: t('contrast'), value: a.contrast || 0, min: -100, max: 100 })}
      ${slider({ desc: '', id: 'adj-saturation', label: t('saturation'), value: a.saturation || 0, min: -100, max: 100 })}
      ${slider({ desc: '', id: 'adj-hue', label: t('hue'), value: a.hue || 0, min: -180, max: 180 })}
    </div>
    <div class="group">
      <h3>${t('levels')}</h3>
      <div class="curves-wrap"><canvas id="hist-canvas" width="512" height="160"></canvas></div>
      <p class="small-note" id="hist-note" style="margin:4px 0 8px"></p>
      ${slider({ desc: '', id: 'lv-inBlack', label: t('blackPoint'), value: lv.inBlack, min: 0, max: 254 })}
      ${slider({ desc: '', id: 'lv-inWhite', label: t('whitePoint'), value: lv.inWhite, min: 1, max: 255 })}
      ${slider({ desc: '', id: 'lv-gamma', label: t('gamma'), value: lv.gamma, min: 0.1, max: 4, step: 0.05 })}
      ${slider({ desc: '', id: 'lv-outBlack', label: t('outputBlack'), value: lv.outBlack, min: 0, max: 255 })}
      ${slider({ desc: '', id: 'lv-outWhite', label: t('outputWhite'), value: lv.outWhite, min: 1, max: 255 })}
    </div>
    <div class="group">
      <h3>${t('curves')}</h3>
      <div class="curves-wrap"><canvas id="curves-canvas" width="512" height="320"></canvas></div>
      <p class="small-note">${t('curveHint')} · ${t('addPoint')} · ${t('removePoint')}</p>
    </div>
    <div class="row">
      <button class="btn block" id="adj-reset">${t('resetAdjust')}</button>
    </div>
    <div class="group">
      <h3>${L('طبقة تعديل', 'Adjustment layer')}</h3>
      <p class="small-note" style="margin:0 0 8px">${L('بتحوّل القيم اللي فوق دي لطبقة لوحدها بتعدّل كل اللي تحتها — الطبقات اللي تحتها بتفضل ببكسلاتها، وتقدر تخفيها أو تمسحها في أي وقت.', 'These values become their own layer that corrects everything beneath it. The layers underneath keep their own pixels, and hiding or deleting this layer brings the design back.')}</p>
      <button class="btn primary" id="adj-as-layer">${L('حوّلها طبقة تعديل', 'Make an adjustment layer')}</button>
      <button class="btn" id="adj-as-layer-sel" style="margin-top:8px">${L('حوّلها طبقة تعديل — على التحديد بس', 'Adjustment layer — inside the selection only')}</button>
      <p class="small-note" id="adj-layer-note" style="margin:6px 0 0"></p>
    </div>`;

  function bind(root) {
    for (const id of ['adj-brightness','adj-contrast','adj-saturation','adj-hue','lv-inBlack','lv-inWhite','lv-gamma','lv-outBlack','lv-outWhite']) {
      bindDesc(root, id, (v) => {
        const d = describeControl(id, v);
        return d ? { text: d.text, formula: d.formula } : '';
      });
    }
    bindSlider(root, 'adj-brightness', (v) => store.setAdjust({ brightness: v }));
    bindSlider(root, 'adj-contrast', (v) => store.setAdjust({ contrast: v }));
    bindSlider(root, 'adj-saturation', (v) => store.setAdjust({ saturation: v }));
    bindSlider(root, 'adj-hue', (v) => store.setAdjust({ hue: v }));
    const levels = () => ({
      inBlack: Number(root.querySelector('#lv-inBlack').value),
      inWhite: Number(root.querySelector('#lv-inWhite').value),
      gamma: Number(root.querySelector('#lv-gamma').value),
      outBlack: Number(root.querySelector('#lv-outBlack').value),
      outWhite: Number(root.querySelector('#lv-outWhite').value)
    });
    // ---- Histogram: the pixels the Levels sliders are about to cut ----
    // The bars are the *input* distribution (what is in the picture now); the two markers move with the
    // sliders and the readout says how much of the picture the current setting crushes. Saying "the
    // histogram updates live" when the bars are the source would be a lie, so the readout carries it.
    const histCanvas = root.querySelector('#hist-canvas');
    const histNote = root.querySelector('#hist-note');
    let hist = null;
    let histSource = '';
    const drawHist = () => {
      if (!histCanvas) return;
      const ctx = histCanvas.getContext('2d');
      const W = histCanvas.width, H = histCanvas.height;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(0, 0, W, H);
      if (!hist || !hist.pixels) {
        // The empty state has to be readable, not a faint label in the corner: measured on the live
        // site, a 16px line on a 512-wide canvas scaled to 338px read as an empty box, so a first-time
        // user saw a dead panel. Bigger, centred, and repeated under the box in real text.
        const title = L('مفيش بكسلات في الطبقة النشطة', 'No pixels in the active layer');
        const hint = L('ارسم أو حط صورة، والهيستوجرام هيظهر هنا', 'Draw something or add an image and the histogram appears here');
        ctx.textAlign = 'center';
        ctx.fillStyle = '#c7cbd1';
        ctx.font = 'bold 22px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(title, W / 2, H / 2 - 6);
        ctx.fillStyle = '#8f959f';
        ctx.font = '16px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(hint, W / 2, H / 2 + 22);
        ctx.textAlign = 'left';
        if (histNote) histNote.textContent = `${title} — ${hint}.`;
        return;
      }
      // Scale to the 99.5th percentile bin, not to the tallest one: a flat background makes one bin
      // enormous and would flatten the rest of the picture to nothing.
      const sorted = Array.from(hist.luma).sort((a, b) => a - b);
      const ceiling = Math.max(1, sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.995))] || 1);
      const xOf = (i) => Math.round((i / hist.bins) * W);
      const yOf = (v) => H - Math.round(Math.min(1, v / ceiling) * (H - 8));
      // Luma as a filled silhouette (how a histogram reads at a glance)…
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let i = 0; i < hist.bins; i++) ctx.lineTo(xOf(i), yOf(hist.luma[i]));
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = 'rgba(232,180,100,0.45)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,180,100,0.95)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // …and the three channels as thin outlines, so a colour cast is visible without hiding the luma.
      for (const [arr, colour] of [[hist.r, 'rgba(239,68,68,0.75)'], [hist.g, 'rgba(34,197,94,0.75)'], [hist.b, 'rgba(96,165,250,0.85)']]) {
        ctx.beginPath();
        for (let i = 0; i < hist.bins; i++) {
          const x = xOf(i), y = yOf(arr[i]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      const lv = levels();
      const markerX = (v) => Math.round((Math.max(0, Math.min(255, v)) / 255) * (W - 1));
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      for (const v of [lv.inBlack, lv.inWhite]) {
        const x = markerX(v);
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      for (const v of [lv.outBlack, lv.outWhite]) {
        const x = markerX(v);
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      const crush = crushWithLevels(hist, lv);
      if (histNote) {
        const src = histSource === 'layer' ? 'الطبقة النشطة' : 'التصميم كله';
        histNote.textContent = `${src} · ${hist.pixels.toLocaleString('en')} بكسل · متوسط ${Math.round(hist.mean)}/255 · أسود صافي ${hist.clipped.shadows.toFixed(1)}% · أبيض صافي ${hist.clipped.highlights.toFixed(1)}% · الإعداد الحالي بيحرق ${crush.shadows}% في الأسود و${crush.highlights}% في الأبيض`;
      }
      histCanvas.dataset.crush = String(crush.shadows + crush.highlights);
    };
    const measureHist = () => {
      try {
        const src = sourceForHistogram(store, store.doc);
        if (!src) { hist = null; histSource = ''; drawHist(); return; }
        histSource = src.kind;
        hist = histogramFromImageData(src.image);
      } catch { hist = null; }
      drawHist();
    };

    for (const id of ['lv-inBlack', 'lv-inWhite', 'lv-gamma', 'lv-outBlack', 'lv-outWhite']) {
      bindSlider(root, id, () => { store.setAdjust({ levels: levels() }); drawHist(); });
    }
    measureHist();
    // Turn the values on this panel into a layer of their own. The panel's own adjustments are left
    // exactly as they are; this is an addition, never a replacement.
    root.querySelector('#adj-as-layer')?.addEventListener('click', () => {
      const note = root.querySelector('#adj-layer-note');
      const a = store.active && store.active.adjust ? { ...store.active.adjust } : {};
      if (!Object.keys(a).length) { if (note) note.textContent = L('مفيش تعديل على الطبقة دي تحوّله.', 'There is no adjustment on this layer to turn into one.'); return; }
      const layer = store.addAdjustmentLayer(a);
      if (note) note.textContent = layer ? L(`اتعملت «${layer.name}» فوق كل حاجة — تراجع واحد بيشيلها.`, `"${layer.name}" is now above everything — one undo removes it.`) : L('معرفتش أضيف الطبقة.', 'Could not add the layer.');
    });
    root.querySelector('#adj-as-layer-sel')?.addEventListener('click', () => {
      const note = root.querySelector('#adj-layer-note');
      const a = store.active && store.active.adjust ? { ...store.active.adjust } : {};
      if (!Object.keys(a).length) { if (note) note.textContent = L('مفيش تعديل على الطبقة دي تحوّله.', 'There is no adjustment on this layer to turn into one.'); return; }
      if (!store.selection || !store.selection.path) {
        if (note) note.textContent = L('مفيش تحديد على الكانفس — اعمل تحديد الأول (M) وبعدين اضغط هنا.', 'There is no selection on the canvas — make one first, then press this.');
        return;
      }
      const layer = store.addAdjustmentLayer(a, 'طبقة تعديل (تحديد)', { fromSelection: true });
      if (note) note.textContent = layer ? L(`اتعملت «${layer.name}» — التصحيح جوّه التحديد بس، والباقي زي ما هو.`, `"${layer.name}" is in — the correction only inside the selection, everything else untouched.`) : L('معرفتش أضيف الطبقة.', 'Could not add the layer.');
    });
    root.querySelector('#adj-reset').addEventListener('click', () => {
      store.resetAdjust();
      root.dispatchEvent(new CustomEvent('sheet:refresh', { bubbles: true }));
    });

    // ---- Curves editor ----
    const canvas = root.querySelector('#curves-canvas');
    const ctx = canvas.getContext('2d');
    let points = (store.active.adjust.curves && store.active.adjust.curves.length > 1)
      ? store.active.adjust.curves.map((p) => ({ ...p }))
      : [{ x: 0, y: 0 }, { x: 255, y: 255 }];
    let dragIndex = -1;
    let longPress = null;

    const toCanvas = (p) => ({ x: (p.x / 255) * canvas.width, y: canvas.height - (p.y / 255) * canvas.height });
    const toCurve = (cx, cy) => ({
      x: Math.round(Math.max(0, Math.min(255, (cx / canvas.width) * 255))),
      y: Math.round(Math.max(0, Math.min(255, (1 - cy / canvas.height) * 255)))
    });

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#141110';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#2c2622';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        const gx = (canvas.width / 4) * i, gy = (canvas.height / 4) * i;
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, canvas.height); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(canvas.width, gy); ctx.stroke();
      }
      const lut = buildCurveLUT(points);
      ctx.strokeStyle = '#e8b464';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x < 256; x += 1) {
        const px = (x / 255) * canvas.width;
        const py = canvas.height - (lut[x] / 255) * canvas.height;
        if (x === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.fillStyle = '#f4efe8';
      for (const p of points) {
        const c = toCanvas(p);
        ctx.beginPath();
        ctx.arc(c.x, c.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#231a10';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    function localPoint(ev) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
        y: ((ev.clientY - rect.top) / rect.height) * canvas.height
      };
    }

    canvas.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      const p = localPoint(ev);
      let nearest = -1, best = 26;
      points.forEach((pt, i) => {
        const c = toCanvas(pt);
        const d = Math.hypot(c.x - p.x, c.y - p.y);
        if (d < best) { best = d; nearest = i; }
      });
      if (nearest >= 0) {
        dragIndex = nearest;
        longPress = setTimeout(() => {
          if (points.length > 2) {
            points.splice(dragIndex, 1);
            dragIndex = -1;
            commit();
            draw();
          }
          longPress = null;
        }, 650);
      } else {
        const np = toCurve(p.x, p.y);
        points.push(np);
        points.sort((m, n) => m.x - n.x);
        dragIndex = points.findIndex((pt) => pt.x === np.x && pt.y === np.y);
        commit();
        draw();
      }
      canvas.setPointerCapture?.(ev.pointerId);
    });

    canvas.addEventListener('pointermove', (ev) => {
      if (dragIndex < 0) return;
      if (longPress) { clearTimeout(longPress); longPress = null; }
      const p = localPoint(ev);
      const np = toCurve(p.x, p.y);
      const isEnd = dragIndex === 0 || dragIndex === points.length - 1;
      points[dragIndex] = isEnd ? { x: dragIndex === 0 ? 0 : 255, y: np.y } : np;
      points.sort((m, n) => m.x - n.x);
      commit();
      draw();
    });

    const end = () => {
      if (longPress) { clearTimeout(longPress); longPress = null; }
      dragIndex = -1;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    function commit() {
      store.setAdjust({ curves: points.map((p) => ({ ...p })) });
    }

    draw();
  }

  return { title: t('adjustments'), html, bind };
}
