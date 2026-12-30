// «قياس التصميم» — the eight numbers from item 1, shown as numbers with a verdict, not as advice.
// The contrast metric is measured against the real pixels under each text layer: the design is
// flattened with its text hidden, so what is sampled is exactly the backdrop the text sits on.
import { dims } from '../../core/dims.js';
import { getLang } from '../../core/i18n.js';
import { measureDesign, measureFlat, lineBoxes, reportLines, contrastRatio } from '../../engines/design-metrics.js';
import { flatten } from '../../engines/export-engine.js';
import { recognizeImage } from '../../engines/ocr-engine.js';

const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

function samplerFor(doc) {
  const W = Number(doc.width) || 1, H = Number(doc.height) || 1;
  const scale = Math.min(1, 900 / Math.max(W, H));
  const backdrop = { ...doc, layers: (doc.layers || []).filter((l) => l.type !== 'text') };
  let canvas = null, ctx = null, img = null;
  try {
    canvas = flatten(backdrop, { scale, opaque: false });
    ctx = canvas.getContext('2d', { willReadFrequently: true });
    img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  } catch { canvas = null; }
  if (!img) return null;
  return (layer) => {
    const x0 = Math.max(0, Math.floor(layer.x * scale));
    const y0 = Math.max(0, Math.floor(layer.y * scale));
    const x1 = Math.min(img.width, Math.ceil((layer.x + layer.w) * scale));
    const y1 = Math.min(img.height, Math.ceil((layer.y + layer.h) * scale));
    if (x1 <= x0 || y1 <= y0) return null;
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * img.width + x) * 4;
        const a = img.data[i + 3];
        if (a < 40) continue;
        r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; n++;
      }
    }
    // Nothing opaque under the text (transparent canvas): say so, so the engine falls back to the
    // document background instead of pretending white was measured.
    if (!n) return null;
    return [r / n, g / n, b / n, 1];
  };
}

// For a flat image there is no layer under the text: the text is *in* the pixels. So each line box is
// split into its two dominant colours — the backdrop (biggest share) and the ink (farthest from it
// with a real share) — and the contrast is measured between those two measured colours.
function twoColours(img, box) {
  const x0 = Math.max(0, Math.floor(box.x)), y0 = Math.max(0, Math.floor(box.y));
  const x1 = Math.min(img.width, Math.ceil(box.x + box.w)), y1 = Math.min(img.height, Math.ceil(box.y + box.h));
  const buckets = new Map();
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * img.width + x) * 4;
      if (img.data[i + 3] < 40) continue;
      const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
      const key = `${r >> 4},${g >> 4},${b >> 4}`;
      const cur = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
      cur.r += r; cur.g += g; cur.b += b; cur.n++; n++;
      buckets.set(key, cur);
    }
  }
  if (!n) return null;
  const list = [...buckets.values()].map((c) => ({ rgb: [c.r / c.n, c.g / c.n, c.b / c.n], share: c.n / n }));
  list.sort((a, b) => b.share - a.share);
  const bg = list[0].rgb;
  const ink = list.slice(1).filter((c) => c.share >= 0.03)
    .sort((a, b) => contrastRatio(b.rgb, bg) - contrastRatio(a.rgb, bg))[0];
  return { bg, fg: ink ? ink.rgb : [Math.abs(255 - bg[0]), Math.abs(255 - bg[1]), Math.abs(255 - bg[2])], share: n };
}

const toHex = (rgb) => '#' + rgb.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

export function metricsSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const html = `
    <div class="group">
      <div class="row wrap">
        <button class="btn primary" id="dm-run">${L('قِس التصميم', 'Measure the design')}</button>
        <button class="btn" id="dm-copy">${L('انسخ التقرير', 'Copy the report')}</button>
      </div>
      <p class="small-note" id="dm-status">${L('٨ مقاييس بأرقام: التسلسل، التباين مع اللي تحت كل نص، الهوامش، محاور المحاذاة، المسافات، الاتزان، الكثافة، التايبوغرافي. القياس على بكسلات التصميم وهندسة الطبقات — مفيش رفع ولا مفتاح.', 'Eight measured numbers: hierarchy, contrast against what is really under each text, margins, alignment axes, spacing, balance, density, typography. Measured from the design pixels and layer geometry — nothing uploaded, no key.')}</p>
    </div>
    <div class="group">
      <h3 style="margin:0 0 6px">${L('أو صورة مسطّحة', 'Or a flat image')}</h3>
      <p class="small-note" style="margin:0 0 8px">${L('التصميم بيتسطّح لصورة، والنص بيتقرا منها (OCR)، والقياس بيتحسب على صناديق السطور اللي اتقرت. التباين هنا بين لون الحبر ولون الخلفية المقاسين من بكسلات نفس السطر.', 'The design is flattened to an image, its text is read back with OCR, and the metrics run over the recognised line boxes. Contrast here is between the ink colour and the backdrop colour measured from that line\'s own pixels.')}</p>
      <button class="btn" id="dm-flat">${L('اقرا الصورة وقِسها', 'Read the image and measure it')}</button>
      <p class="small-note" id="dm-flat-status"></p>
      <div id="dm-flat-lines" class="small-note"></div>
    </div>
    <div id="dm-out"></div>`;
  return {
    html,
    // openSheet wires panels through bind(root, refresh), so this panel uses the same contract.
    bind(root, refresh) {
      void refresh;
      const out = root.querySelector('#dm-out');
      const status = root.querySelector('#dm-status');
      let last = null;

      const run = () => {
        const doc = store.doc;
        if (!doc) { status.textContent = L('مفيش مستند.', 'No document.'); return; }
        const t0 = Date.now();
        const sampleUnder = samplerFor(doc);
        const report = measureDesign(doc, { sampleUnder });
        report.tookMs = Date.now() - t0;
        report.contrastMeasured = sampleUnder ? report.metrics.find((m) => m.id === 'contrast')?.extra?.measured ?? 0 : 0;
        last = report;
        render(report);
      };

      const render = (report) => {
        const tone = { ok: 'var(--ok, #16a34a)', minor: 'var(--warn, #d97706)', major: 'var(--danger, #dc2626)' }[report.verdict] || '#666';
        const head = `<div class="group" style="border-left:4px solid ${tone}">
          <h3 style="margin:0">${L('النتيجة', 'Verdict')}: <span style="color:${tone}">${
            report.verdict === 'ok' ? L('سليم', 'clean') : report.verdict === 'minor' ? L('ملاحظات بسيطة', 'minor notes') : L('مشاكل واضحة', 'clear problems')}</span></h3>
          <p class="small-note">${report.warnings} ${L('تحذير من', 'warnings of')} ${report.metrics.length} ${L('مقياس', 'metrics')} · ${L('المقاس', 'canvas')} ${dims(report.doc.width, report.doc.height)} · ${report.source === 'image' ? L('السطور المقرؤة', 'recognised lines') : L('الطبقات', 'layers')} ${report.doc.layers} · ${report.tookMs}ms</p>
        </div>`;
        const rows = report.metrics.map((m) => {
          const icon = m.status === 'warn' ? '⚠' : m.status === 'ok' ? '✓' : '·';
          const color = m.status === 'warn' ? '#dc2626' : m.status === 'ok' ? '#16a34a' : '#888';
          const val = m.value == null ? '—' : `${m.value} ${esc(m.unit || '')}`;
          return `<div class="group" data-metric="${esc(m.id)}" data-status="${esc(m.status)}">
            <div class="row wrap" style="justify-content:space-between;align-items:baseline">
              <strong style="color:${color}">${icon} ${esc(m.label)}</strong>
              <span style="font-variant-numeric:tabular-nums"><strong>${esc(val)}</strong></span>
            </div>
            <p class="small-note" style="margin:4px 0 0">${esc(m.detail)}</p>
          </div>`;
        }).join('');
        out.innerHTML = head + rows;
      };

      root.querySelector('#dm-run')?.addEventListener('click', run);
      root.querySelector('#dm-copy')?.addEventListener('click', async () => {
        if (!last) run();
        if (!last) return;
        const text = reportLines(last);
        try { await navigator.clipboard.writeText(text); status.textContent = L('التقرير اتنسخ.', 'Report copied.'); }
        catch { status.textContent = text; }
      });
      const flatBtn = root.querySelector('#dm-flat');
      const flatStatus = root.querySelector('#dm-flat-status');
      const flatLines = root.querySelector('#dm-flat-lines');
      flatBtn?.addEventListener('click', async () => {
        const doc = store.doc;
        if (!doc) return;
        flatBtn.disabled = true;
        flatStatus.textContent = L('بسطّح التصميم…', 'flattening…');
        try {
          const scale = Math.min(1, 1400 / Math.max(doc.width, doc.height));
          const canvas = flatten(doc, { scale, opaque: true });
          const dataUrl = canvas.toDataURL('image/png');
          flatStatus.textContent = L('بقرا النص من الصورة…', 'reading the text…');
          const ocr = await recognizeImage(dataUrl, { lang: 'ara' });
          if (!ocr || !ocr.ok) {
            flatStatus.textContent = L('القراءة من الصورة مش متاحة دلوقتي: ' + ((ocr && ocr.reason) || 'unknown'), 'Reading the image is not available right now: ' + ((ocr && ocr.reason) || 'unknown'));
            flatBtn.disabled = false;
            return;
          }
          const boxes = lineBoxes(ocr.words, { minConfidence: 40 });
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const sampled = boxes.map((b) => twoColours(img, b));
          const scaled = boxes.map((b, i) => ({
            ...b,
            x: b.x / scale, y: b.y / scale, w: b.w / scale, h: b.h / scale,
            size: b.size / scale,
            // The ink colour measured from the pixels, so contrast is between two real colours.
            color: sampled[i] ? toHex(sampled[i].fg) : '#000000'
          }));
          const report = measureFlat({
            width: doc.width, height: doc.height, boxes: scaled,
            background: doc.background || '#ffffff',
            sampleUnder: (layer) => {
              const i = scaled.findIndex((b) => b.id === layer.id);
              const s = i >= 0 ? sampled[i] : null;
              return s ? s.bg : null;
            }
          });
          report.doc = { width: doc.width, height: doc.height, layers: scaled.length };
          report.tookMs = ocr.ms || 0;
          last = report;
          render(report);
          flatStatus.textContent = `${L('اتقرا', 'read')} ${ocr.words.length} ${L('كلمة', 'words')} → ${boxes.length} ${L('سطر', 'lines')} · ${L('ثقة', 'confidence')} ${ocr.confidence}% · ${ocr.ms}ms`;
          flatLines.innerHTML = boxes.slice(0, 12).map((b) => `<div>${esc(b.text)}</div>`).join('');
        } catch (err) {
          flatStatus.textContent = L('القياس على الصورة وقع: ', 'Measuring the image failed: ') + String(err && err.message || err);
        } finally {
          flatBtn.disabled = false;
        }
      });

      if (handlers.autorun !== false) setTimeout(run, 60);
    }
  };
}
