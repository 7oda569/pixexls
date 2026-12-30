// Resource registry panel (req. 205): what this design needs from outside itself, what is there, and
// what is missing. Missing rows come first and say why; every row can jump to the layer that uses it.
import { getLang } from '../../core/i18n.js';
import { collectResources, reasonLabel, KINDS } from '../../engines/resource-registry.js';

export function resourceSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  const html = `
    <div class="group">
      <h3>${L('سجل الأصول', 'Resource registry')}</h3>
      <p class="small-note">${L('كل حاجة التصميم ده بيعتمد عليها من برّه: الخطوط اللي طبقات النص بتستخدمها، الصور المضمّنة، المصادر الذكية، وملفات الفيديو — واللي <b>ناقص</b> أول حاجة.', 'Everything this design depends on from outside: the fonts its text layers use, embedded images, smart sources and video clips — with what is <b>missing</b> first.')}</p>
      <div class="row wrap" style="gap:8px;align-items:center;margin-top:8px">
        <button class="btn primary" id="rr-check">${L('افحص المستند', 'Scan the document')}</button>
        <label class="row" style="gap:6px;align-items:center"><input type="checkbox" id="rr-only-missing"> <span class="small-note">${L('الناقص بس', 'Missing only')}</span></label>
      </div>
      <div class="small-note" id="rr-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group"><div id="rr-list"></div></div>`;

  const bind = (root) => {
    const state = root.querySelector('#rr-state');
    const list = root.querySelector('#rr-list');
    const onlyMissing = root.querySelector('#rr-only-missing');
    let report = null;

    const badge = (row) => row.present
      ? `<span class="badge ok">${L('موجود', 'present')}</span>`
      : `<span class="badge wip">${L('ناقص', 'missing')}</span>`;

    const paint = () => {
      if (!list || !report) return;
      const rows = onlyMissing && onlyMissing.checked ? report.missing : report.all;
      if (!rows.length) {
        list.innerHTML = `<p class="small-note">${onlyMissing && onlyMissing.checked
          ? L('مفيش أصول ناقصة — كل اللي التصميم محتاجه موجود.', 'Nothing is missing — everything the design needs is here.')
          : L('التصميم مفيهوش خطوط ولا صور لسه.', 'This design has no fonts or images yet.')}</p>`;
        return;
      }
      list.innerHTML = rows.map((r) => {
        const kind = KINDS[r.kind] ? (ar ? KINDS[r.kind].ar : KINDS[r.kind].en) : r.kind;
        const used = r.kind === 'font'
          ? L(`${r.layers.length} طبقة نص · ${r.characters} حرف`, `${r.layers.length} text layers · ${r.characters} chars`)
          : esc(r.layerName);
        return `<div class="row wrap" data-rr-row="${esc(r.layerId || r.name)}" style="gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line)">
          <span class="small-note">${esc(kind)}</span>
          <b dir="auto" style="flex:1;min-width:0">${esc(r.name)}</b>
          ${badge(r)}
          <span class="small-note">${used}</span>
          ${r.reason ? `<span class="small-note">${esc(reasonLabel(r.reason, ar))}</span>` : ''}
          ${r.layerId ? `<button class="chip" data-rr-go="${esc(r.layerId)}">${L('روح للطبقة', 'Go to layer')}</button>` : ''}
        </div>`;
      }).join('');
      list.querySelectorAll('[data-rr-go]').forEach((b) => b.addEventListener('click', () => {
        store.setActiveLayer?.(b.dataset.rrGo);
        if (state) state.textContent = L('اتحددت الطبقة اللي بتستخدم الأصل ده.', 'Selected the layer that uses it.');
      }));
    };

    const scan = async () => {
      if (state) state.textContent = L('بيفحص…', 'Scanning…');
      try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch { /* older browser */ }
      report = collectResources(store.doc);
      const c = report.counts;
      if (state) {
        state.textContent = c.missing
          ? L(`${c.missing} ناقص من ${c.total} أصل — ${c.fonts} خط · ${c.images} صورة · ${c.smart} مصدر ذكي · ${c.video} فيديو.`,
              `${c.missing} of ${c.total} resources are missing — ${c.fonts} fonts · ${c.images} images · ${c.smart} smart sources · ${c.video} video.`)
          : L(`كل الأصول موجودة: ${c.total} أصل — ${c.fonts} خط · ${c.images} صورة · ${c.smart} مصدر ذكي · ${c.video} فيديو.`,
              `Everything is present: ${c.total} resources — ${c.fonts} fonts · ${c.images} images · ${c.smart} smart sources · ${c.video} video.`);
      }
      paint();
    };

    root.querySelector('#rr-check')?.addEventListener('click', scan);
    onlyMissing?.addEventListener('change', paint);
    scan();
  };

  return { title: L('سجل الأصول', 'Resource registry'), html, bind };
}
