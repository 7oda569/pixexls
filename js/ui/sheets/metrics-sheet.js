// «قياس التصميم» — the eight numbers from item 1, shown as numbers with a verdict, not as advice.
// The contrast metric is measured against the real pixels under each text layer: the design is
// flattened with its text hidden, so what is sampled is exactly the backdrop the text sits on.
import { getLang } from '../../core/i18n.js';
import { measureDesign, reportLines } from '../../engines/design-metrics.js';
import { flatten } from '../../engines/export-engine.js';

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
          <p class="small-note">${report.warnings} ${L('تحذير من', 'warnings of')} ${report.metrics.length} ${L('مقياس', 'metrics')} · ${L('المقاس', 'canvas')} ${report.doc.width}×${report.doc.height} · ${L('الطبقات', 'layers')} ${report.doc.layers} · ${report.tookMs}ms</p>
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
      if (handlers.autorun !== false) setTimeout(run, 60);
    }
  };
}
