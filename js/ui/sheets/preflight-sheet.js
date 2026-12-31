// «فحص الطباعة» — preflight for print: pictures with too few pixels, fonts nobody has, elements the
// trim will cut. Every number comes from the engine, which measures the document and the real pixel
// size of each picture. Nothing here uploads anything or needs a key.
import { getLang } from '../../core/i18n.js';
import { ARABIC_FONTS, LATIN_FONTS } from '../../engines/text-engine.js';
import { PAPER_MM, preflight, naturalSizer, reportLines } from '../../engines/preflight.js';

const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const FAMILIES = [...new Set([...ARABIC_FONTS, ...LATIN_FONTS].map((f) => f.family))];

export function preflightSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const papers = Object.keys(PAPER_MM);
  const html = `
    <div class="group">
      <h3 style="margin:0 0 6px">${L('الورق اللي هيتطبع عليه', 'The paper it will print on')}</h3>
      <div class="row wrap">
        <div class="field grow"><span class="lbl">${L('الورق', 'Paper')}</span>
          <select class="input" id="pf-paper">
            ${papers.map((k) => `<option value="${k}"${k === 'A4' ? ' selected' : ''}>${k} — ${PAPER_MM[k].w}×${PAPER_MM[k].h} ${L('مم', 'mm')}</option>`).join('')}
          </select>
        </div>
        <div class="field"><span class="lbl">${L('bleed (مم)', 'bleed (mm)')}</span>
          <input class="input" id="pf-bleed" type="number" min="0" max="20" step="0.5" value="3" style="width:80px">
        </div>
        <div class="field"><span class="lbl">${L('دقة مطلوبة (dpi)', 'target dpi')}</span>
          <input class="input" id="pf-dpi" type="number" min="72" max="600" step="1" value="300" style="width:88px">
        </div>
      </div>
      <div class="row wrap" style="margin-top:8px">
        <button class="btn primary" id="pf-run">${L('افحص للطباعة', 'Run preflight')}</button>
        <button class="btn" id="pf-copy">${L('انسخ التقرير', 'Copy the report')}</button>
      </div>
      <p class="small-note" style="margin:6px 0 0">${L('المقاس بالبكسل مش بالمليمتر، فالتصميم بيتقاس على الورق اللي تختاره: نفس الـ٢٤٨٠ بكسل = ٣٠٠ppi على A4 و١٢٢ppi على A2. الفحص بيقيس الصور والخطوط والقص — مش بيعمل بروفايل ألوان ولا بيحوّل CMYK، وألوان الشاشة مش ألوان المطبعة.', 'The document is sized in pixels, not millimetres, so it is measured against the paper you pick: the same 2480px is 300ppi on A4 and 122ppi on A2. This checks pictures, fonts and the trim — it does not do a colour profile or a CMYK conversion, and screen colour is not press colour.')}</p>
    </div>
    <div id="pf-out"></div>`;
  return {
    title: L('فحص الطباعة', 'Print preflight'),
    html,
    bind(root, refresh) {
      void refresh;
      const out = root.querySelector('#pf-out');
      const paperSel = root.querySelector('#pf-paper');
      const bleedIn = root.querySelector('#pf-bleed');
      const dpiIn = root.querySelector('#pf-dpi');
      let last = null;

      const settings = () => ({
        paper: PAPER_MM[paperSel.value] || PAPER_MM.A4,
        bleedMm: Number(bleedIn.value),
        targetDpi: Number(dpiIn.value) || 300
      });

      const render = (report) => {
        const tone = { ok: '#16a34a', minor: '#d97706', blocked: '#dc2626' }[report.verdict] || '#666';
        const label = report.verdict === 'ok' ? L('جاهز للطباعة', 'ready to print')
          : report.verdict === 'minor' ? L('فيه ملاحظات', 'has notes') : L('فيه مشاكل تمنع الطباعة', 'blocking problems');
        const head = `<div class="group" data-verdict="${esc(report.verdict)}" style="border-left:4px solid ${tone}">
          <h3 style="margin:0">${L('النتيجة', 'Verdict')}: <span style="color:${tone}">${label}</span></h3>
          <p class="small-note" style="margin:4px 0 0" data-counts="${report.errors}/${report.warns}">${report.errors} ${L('خطأ', 'errors')} · ${report.warns} ${L('تحذير', 'warnings')} · ${report.notes} ${L('ملاحظة', 'notes')} · ${L('الورق', 'paper')} ${report.paper.w}×${report.paper.h} ${L('مم', 'mm')} → ${report.ppi} ppi · ${L('صور', 'pictures')} ${report.counts.images} · ${L('نصوص', 'texts')} ${report.counts.texts}</p>
        </div>`;
        const rows = report.issues.map((i) => {
          const color = i.severity === 'error' ? '#dc2626' : i.severity === 'warn' ? '#d97706' : '#6b7280';
          const icon = i.severity === 'error' ? '✕' : i.severity === 'warn' ? '⚠' : '·';
          const pick = i.layerId ? `<div class="row" style="margin-top:6px"><button class="chip pf-pick" data-layer="${esc(i.layerId)}">${L('اختار الطبقة', 'Select layer')}</button></div>` : '';
          return `<div class="group" data-kind="${esc(i.kind)}" data-severity="${esc(i.severity)}">
            <div class="row wrap" style="justify-content:space-between;align-items:baseline">
              <strong style="color:${color}">${icon} ${esc(i.title)}</strong>
              <span style="font-variant-numeric:tabular-nums">${i.value == null ? '' : esc(i.value) + ' ' + esc(i.unit || '')}</span>
            </div>
            <p class="small-note" style="margin:4px 0 0">${esc(i.detail)}</p>
            ${pick}
          </div>`;
        }).join('');
        out.innerHTML = head + rows;
        out.querySelectorAll('.pf-pick').forEach((b) => {
          b.addEventListener('click', () => {
            const id = b.dataset.layer;
            if (store && typeof store.setActiveLayer === 'function' && store.setActiveLayer(id)) {
              b.textContent = L('اتاختارت', 'Selected');
              b.disabled = true;
            }
          });
        });
      };

      const run = async () => {
        const doc = store && store.doc;
        if (!doc) { out.innerHTML = `<div class="group"><p class="small-note">${L('مفيش مستند.', 'No document.')}</p></div>`; return; }
        const btn = root.querySelector('#pf-run');
        btn.disabled = true;
        const sizeOf = naturalSizer();
        const sizes = new Map();
        for (const layer of doc.layers) {
          if (layer.type !== 'raster') continue;
          sizes.set(layer.id, await sizeOf(layer));
        }
        const s = settings();
        const report = preflight(doc, { ...s, families: FAMILIES, natural: (l) => sizes.get(l.id) || null });
        last = report;
        render(report);
        btn.disabled = false;
      };

      root.querySelector('#pf-run')?.addEventListener('click', run);
      root.querySelector('#pf-copy')?.addEventListener('click', async () => {
        if (!last) await run();
        if (!last) return;
        const text = reportLines(last, ar);
        try { await navigator.clipboard.writeText(text); } catch { /* clipboard blocked: the report is on screen anyway */ }
      });
      // Changing the paper re-measures immediately: a dpi number left over from another paper is worse
      // than no number at all.
      paperSel?.addEventListener('change', () => { if (last) run(); });
      bleedIn?.addEventListener('change', () => { if (last) run(); });
      dpiIn?.addEventListener('change', () => { if (last) run(); });
    }
  };
}
