// Color adjustments panel — brightness/contrast, saturation, hue, Levels and a real Curves editor.
// Everything is non-destructive: values live on the layer, the pixels are re-rendered from them.
import { t } from '../../core/i18n.js';
import { slider, bindSlider } from '../ui-kit.js';
import { buildCurveLUT, isIdentity } from '../../engines/color-engine.js';

export function adjustSheet(store) {
  const layer = store.active;
  if (!layer) return { title: t('adjustments'), html: `<p class="small-note">${t('noLayer')}</p>`, bind: () => {} };
  const a = layer.adjust || {};
  const lv = a.levels || { inBlack: 0, inWhite: 255, gamma: 1, outBlack: 0, outWhite: 255 };
  const html = `
    <div class="group">
      <h3>${t('adjustments')}</h3>
      ${slider({ id: 'adj-brightness', label: t('brightness'), value: a.brightness || 0, min: -100, max: 100 })}
      ${slider({ id: 'adj-contrast', label: t('contrast'), value: a.contrast || 0, min: -100, max: 100 })}
      ${slider({ id: 'adj-saturation', label: t('saturation'), value: a.saturation || 0, min: -100, max: 100 })}
      ${slider({ id: 'adj-hue', label: t('hue'), value: a.hue || 0, min: -180, max: 180 })}
    </div>
    <div class="group">
      <h3>${t('levels')}</h3>
      ${slider({ id: 'lv-inBlack', label: t('blackPoint'), value: lv.inBlack, min: 0, max: 254 })}
      ${slider({ id: 'lv-inWhite', label: t('whitePoint'), value: lv.inWhite, min: 1, max: 255 })}
      ${slider({ id: 'lv-gamma', label: t('gamma'), value: lv.gamma, min: 0.1, max: 4, step: 0.05 })}
      ${slider({ id: 'lv-outBlack', label: t('outputBlack'), value: lv.outBlack, min: 0, max: 255 })}
      ${slider({ id: 'lv-outWhite', label: t('outputWhite'), value: lv.outWhite, min: 1, max: 255 })}
    </div>
    <div class="group">
      <h3>${t('curves')}</h3>
      <div class="curves-wrap"><canvas id="curves-canvas" width="512" height="320"></canvas></div>
      <p class="small-note">${t('curveHint')} · ${t('addPoint')} · ${t('removePoint')}</p>
    </div>
    <div class="row">
      <button class="btn block" id="adj-reset">${t('resetAdjust')}</button>
    </div>`;

  function bind(root) {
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
    for (const id of ['lv-inBlack', 'lv-inWhite', 'lv-gamma', 'lv-outBlack', 'lv-outWhite']) {
      bindSlider(root, id, () => store.setAdjust({ levels: levels() }));
    }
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
