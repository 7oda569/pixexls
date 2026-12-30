// «عناصر التصميم» — what is actually in the picture, measured: the flat image is split into regions
// by colour similarity and connected components, each one labelled by measurement (background,
// photo, text, shape, line) and shown with its box, size and average colour. Tapping a row selects
// that region on the canvas so the user can act on it.
//
// This is not object naming: it does not say "a cup". It says "this block of pixels, 120×80 at 60,60,
// 100% solid, colour #e11d48, no edges" — which is what an editor needs to select and remove it.
import { dims, pair } from '../../core/dims.js';
import { getLang } from '../../core/i18n.js';
import { flatten } from '../../engines/export-engine.js';
import { detectElements, subjectBox } from '../../engines/regions-engine.js';
import { removeRegion } from '../../engines/remove-engine.js';

let carryNote = null;
const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

const KIND_LABEL = {
  background: ['خلفية', 'background'],
  photo: ['صورة', 'photo'],
  text: ['نص', 'text'],
  shape: ['شكل', 'shape'],
  line: ['خط', 'line'],
  region: ['منطقة', 'region']
};

export function elementsSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const html = `
    <div class="group">
      <div class="row wrap">
        <button class="btn primary" id="el-run">${L('اكتشف عناصر التصميم', 'Detect the elements')}</button>
        <button class="btn" id="el-tolerance">${L('حساسية أدق', 'Finer sensitivity')}</button>
      </div>
      <p class="small-note" id="el-status">${L('الاكتشاف بالقياس: تشابه ألوان + مناطق متصلة + كثافة حواف. مفيش موديل ومفيش تحميل ومفيش مفتاح — وبيسمّي المناطق بنوعها (خلفية/صورة/نص/شكل/خط) مش باسم الشيء.', 'Detection is measured: colour similarity, connected regions and edge density. No model, no download, no key — and it labels regions by kind (background/photo/text/shape/line), not by object name.')}</p>
    </div>
    <div class="group" id="el-preview-group" hidden>
      <h3 style="margin:0 0 6px">${L('المناطق على التصميم', 'The regions on the design')}</h3>
      <canvas id="el-preview" style="display:block;margin:0 auto;max-width:100%;max-height:132px;border-radius:8px;background:#111"></canvas>
      <p class="small-note" id="el-summary"></p>
    </div>
    <div id="el-list"></div>`;

  return {
    html,
    bind(root) {
      const status = root.querySelector('#el-status');
      const list = root.querySelector('#el-list');
      const previewGroup = root.querySelector('#el-preview-group');
      const preview = root.querySelector('#el-preview');
      const summary = root.querySelector('#el-summary');
      let tolerance = 48;
      let report = null;

      const drawPreview = (canvas, res) => {
        const scale = Math.min(1, 900 / Math.max(canvas.width, canvas.height));
        const out = root.querySelector('#el-preview');
        out.width = Math.round(canvas.width * scale);
        out.height = Math.round(canvas.height * scale);
        const ctx = out.getContext('2d');
        ctx.drawImage(canvas, 0, 0, out.width, out.height);
        const palette = { background: '#64748b', photo: '#f59e0b', text: '#22d3ee', shape: '#a3e635', line: '#e879f9', region: '#94a3b8' };
        ctx.lineWidth = 2;
        for (const el of res.elements) {
          ctx.strokeStyle = palette[el.kind] || '#fff';
          ctx.strokeRect(el.x * scale, el.y * scale, el.w * scale, el.h * scale);
        }
      };

      const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const run = () => {
        const doc = store.doc;
        if (!doc) { status.textContent = L('مفيش مستند.', 'No document.'); return; }
        const t0 = Date.now();
        const scale = Math.min(1, 900 / Math.max(doc.width, doc.height));
        const canvas = flatten(doc, { scale, opaque: true });
        const img = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
        const res = detectElements(img, { tolerance, minArea: Math.max(200, Math.round(img.width * img.height * 0.002)) });
        // Back to document units, so the numbers mean something to the user.
        res.elements = res.elements.map((e) => ({
          ...e, x: Math.round(e.x / scale), y: Math.round(e.y / scale),
          w: Math.round(e.w / scale), h: Math.round(e.h / scale)
        }));
        report = res;
        const took = Date.now() - t0;
        const subject = subjectBox(res);
        // If an action just happened, its line outranks the measurement line for a couple of seconds.
        status.textContent = `${L('اتلقى', 'Found')} ${res.elements.length} ${L('منطقة', 'regions')} · ${L('القياس', 'measured')} ${took}ms · ${L('الحساسية', 'tolerance')} ${tolerance}`;
        previewGroup.hidden = false;
        drawPreview(canvas, res);
        summary.textContent = subject
          ? `${L('صندوق الموضوع', 'Subject box')}: ${dims(subject.w, subject.h)} ${L('على', 'at')} ${pair(subject.x, subject.y)}`
          : L('مفيش موضوع منفصل عن الخلفية.', 'No subject separate from the background.');
        list.innerHTML = res.elements.map((e, i) => {
          const [arName, enName] = KIND_LABEL[e.kind] || [e.kind, e.kind];
          // One compact line per region: the panel has to hold every row on a phone without the user
          // scrolling to reach the last one (that rule came out of an earlier review).
          return `<div class="group" data-element="${i}" data-kind="${esc(e.kind)}" style="padding:6px 10px">
            <div class="row wrap" style="justify-content:space-between;align-items:baseline;gap:6px">
              <strong style="white-space:nowrap">${i + 1}. ${L(arName, enName)}</strong>
              <span class="small-note" style="font-variant-numeric:tabular-nums;white-space:nowrap">${dims(e.w, e.h)} · ${pair(e.x, e.y)}</span>
            </div>
            <div class="row" style="justify-content:space-between;align-items:center;margin-top:2px;gap:6px">
              <span class="small-note" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
                <span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${esc(e.color)};vertical-align:-1px"></span>
                ${esc(e.color)} · ${L('امتلاء', 'solid')} ${e.fill}% · ${L('حواف', 'edges')} ${e.density}
              </span>
              ${e.kind === 'background' ? '' : `<span style="display:flex;gap:4px;flex:0 0 auto">
                <button class="chip" id="el-copy-${i}" data-copy="${i}">${L('انسخ', 'Copy')}</button>
                <button class="chip" id="el-del-${i}" data-del="${i}">${L('امسح', 'Remove')}</button>
              </span>`}
            </div>
          </div>`;
        }).join('');
      };

      // Removing a region: the element's pixels are filled from their neighbours and the result lands
      // as one corrected layer on top, so the original layers are untouched and undo brings them back.
      const removeAt = async (index) => {
        const doc = store.doc;
        const el = report && report.elements[index];
        if (!doc || !el) return;
        const t0 = Date.now();
        status.textContent = L('بمسح المنطقة…', 'removing the region…');
        try {
          const scale = Math.min(1, 1400 / Math.max(doc.width, doc.height));
          const canvas = flatten(doc, { scale, opaque: true });
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const res = removeRegion(img, {
            x: Math.round(el.x * scale), y: Math.round(el.y * scale),
            w: Math.round(el.w * scale), h: Math.round(el.h * scale),
            color: el.color
          }, { tolerance: 90, grow: 2, passes: 80 });
          if (!res.removed) { status.textContent = L('مفيش بكسلات اتشالت — جرّب «حساسية أدق».', 'No pixels were removed — try finer sensitivity.'); return; }
          const fixed = document.createElement('canvas');
          fixed.width = res.width; fixed.height = res.height;
          fixed.getContext('2d').putImageData(new ImageData(res.data, res.width, res.height), 0, 0);
          const out = document.createElement('canvas');
          out.width = doc.width; out.height = doc.height;
          const octx = out.getContext('2d');
          octx.imageSmoothingQuality = 'high';
          octx.drawImage(fixed, 0, 0, doc.width, doc.height);
          // addImageLayer commits on its own; a second commit here made the snapshot identical to the
          // state after the layer was added, so undo had nothing to go back to.
          store.addImageLayer(out.toDataURL('image/png'), doc.width, doc.height, L('منطقة ممسوحة', 'removed region'));
          store.bus.emit('doc:changed', store.doc);
          // Measure again first, then say what happened: run() is async now (it paints «بأقيس» first),
          // so without the await its own status line overwrote the removal message.
          run();
          status.textContent = `${L('اتشال', 'removed')} ${res.removed} ${L('بكسل', 'px')} · ${L('الحشو مقابل الحلقة', 'fill vs ring')} ${res.fillVsRing} · ${Date.now() - t0}ms`;
        } catch (err) {
          status.textContent = L('المسح وقع: ', 'Removal failed: ') + String(err && err.message || err);
        }
      };
      // Copying an element: its pixels come out of the flattened design as their own layer, placed
      // exactly where they were. That is how a piece of one picture is reused in another.
      const copyAt = (index) => {
        const doc = store.doc;
        const el = report && report.elements[index];
        if (!doc || !el) return;
        try {
          const scale = Math.min(1, 1400 / Math.max(doc.width, doc.height));
          const canvas = flatten(doc, { scale, opaque: true });
          const src = canvas.getContext('2d', { willReadFrequently: true });
          const sx = Math.round(el.x * scale), sy = Math.round(el.y * scale);
          const sw = Math.max(1, Math.round(el.w * scale)), sh = Math.max(1, Math.round(el.h * scale));
          const img = src.getImageData(sx, sy, sw, sh);
          const piece = document.createElement('canvas');
          piece.width = sw; piece.height = sh;
          piece.getContext('2d').putImageData(img, 0, 0);
          const layer = store.addImageLayer(piece.toDataURL('image/png'), sw, sh, L('عنصر منسوخ', 'copied element'));
          if (layer) {
            // addImageLayer centres the layer and commits; move it back into place WITHOUT a second
            // commit, otherwise undo only steps back to the centred copy instead of removing it.
            store.updateLayer(layer.id, { x: el.x, y: el.y }, { commit: false, label: 'place-copy' });
          }
          store.bus.emit('doc:changed', store.doc);
          run();
          // `doc:changed` rebuilds this panel and the rebuilt panel's autorun measures again ~60ms later,
          // so the line is written once more after that.
          const copiedMsg = `${L('اتنسخ', 'copied')} ${el.w}×${el.h} ${L('كطبقة جديدة على', 'as a new layer at')} (${el.x}, ${el.y})`;
          status.textContent = copiedMsg;
          setTimeout(() => { const node = document.querySelector('#el-status'); if (node) node.textContent = copiedMsg; }, 140);
        } catch (err) {
          status.textContent = L('النسخ وقع: ', 'Copy failed: ') + String(err && err.message || err);
        }
      };

      // Delegated: the rows are re-rendered on every measurement, so per-row listeners would be lost.
      list.addEventListener('click', (ev) => {
        const t = ev.target && ev.target.closest ? ev.target : null;
        const del = t ? t.closest('[data-del]') : null;
        const cpy = t ? t.closest('[data-copy]') : null;
        if (del) removeAt(Number(del.dataset.del));
        else if (cpy) copyAt(Number(cpy.dataset.copy));
      });

      // The detection on a phone photo takes 0.7–1.5s and it is synchronous, so pressing the button used
      // to leave the panel frozen on the old text with no sign of work. Paint the line, let it land
      // (two frames), then measure. The action paths below still call run() synchronously.
      root.querySelector('#el-run')?.addEventListener('click', async () => {
        carryNote = null;
        status.textContent = L('بأقيس الصورة…', 'measuring the image…');
        await nextFrame();
        run();
      });
      root.querySelector('#el-tolerance')?.addEventListener('click', () => {
        tolerance = tolerance === 48 ? 24 : 48;
        status.textContent = `${L('الحساسية', 'tolerance')} ${tolerance}`;
        run();
      });
      if (handlers.autorun !== false) setTimeout(run, 60);
    }
  };
}
