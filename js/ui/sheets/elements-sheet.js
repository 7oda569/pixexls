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
            <div class="small-note" style="margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
              <span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${esc(e.color)};vertical-align:-1px"></span>
              ${esc(e.color)} · ${L('امتلاء', 'solid')} ${e.fill}% · ${L('حواف', 'edges')} ${e.density}
            </div>
          </div>`;
        }).join('');
      };

      root.querySelector('#el-run')?.addEventListener('click', run);
      root.querySelector('#el-tolerance')?.addEventListener('click', () => {
        tolerance = tolerance === 48 ? 24 : 48;
        status.textContent = `${L('الحساسية', 'tolerance')} ${tolerance}`;
        run();
      });
      if (handlers.autorun !== false) setTimeout(run, 60);
    }
  };
}
