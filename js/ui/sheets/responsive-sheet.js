// Responsive panel (req. 53): one layout per breakpoint, previewed on real pixels, audited for what
// actually overflows the width, and exported as an image at that width.
import { safeFileName } from '../../engines/export-engine.js';
import { getLang } from '../../core/i18n.js';
import { ensureBreakpoints, addBreakpoint, renderBreakpoint, captureOverride, autoRefit, auditBreakpoint, deriveDoc } from '../../engines/responsive.js';

export function responsiveSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  let selected = null;

  const html = `
    <div class="group">
      <h3>${L('نقاط التوقف', 'Breakpoints')}</h3>
      <p class="small-note">${L('لكل عرض تخطيطه: بتختار النقطة، بتشوف التصميم بعرضها، والبرنامج بيقول إيه اللي بيخرج برّه أو بيبقى صغير. التخطيط بيتحفظ لكل نقطة لوحده — الأصل مش بيتغيّر.', 'Each width has its own layout: pick a breakpoint, see the design at that width, and the editor reports what falls outside it or gets too small. Each breakpoint keeps its own layout — the original is untouched.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px" id="rs-list"></div>
      <div class="row wrap" style="gap:6px;margin-top:10px">
        <input id="rs-width" type="number" min="200" max="5000" step="1" placeholder="1024" style="width:110px" aria-label="${L('عرض نقطة جديدة', 'New breakpoint width')}">
        <button class="btn" id="rs-add">${L('أضف نقطة توقف', 'Add a breakpoint')}</button>
      </div>
      <div class="small-note" id="rs-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group" id="rs-body" hidden>
      <h3 id="rs-title"></h3>
      <div id="rs-preview" style="margin-bottom:8px"></div>
      <ul class="list-plain" id="rs-audit"></ul>
      <div class="row wrap" style="gap:6px;margin-top:10px">
        <button class="btn primary" id="rs-refit">${L('حاذي تلقائيًا لعرض النقطة', 'Auto-fit to this width')}</button>
        <button class="btn" id="rs-capture">${L('سجّل التخطيط الحالي لهذه النقطة', 'Save the current layout for this breakpoint')}</button>
        <button class="btn" id="rs-audit-btn">${L('افحص من جديد', 'Check again')}</button>
        <button class="btn" id="rs-export">${L('صدّر صورة بعرض النقطة', 'Export an image at this width')}</button>
      </div>
      <div class="small-note" id="rs-result"></div>
    </div>`;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function label(bp) { return ar ? (bp.nameAr || `${bp.width}px`) : (bp.nameEn || `${bp.width}px`); }

  function renderList(root) {
    const list = ensureBreakpoints(store.doc);
    const host = root.querySelector('#rs-list');
    if (!host) return;
    host.innerHTML = list.map((bp) => `<button class="btn${selected === bp.id ? ' primary' : ''}" data-rs-bp="${esc(bp.id)}">${esc(label(bp))} · <span dir="ltr">${bp.width}px</span></button>`).join('');
    host.querySelectorAll('[data-rs-bp]').forEach((btn) => {
      btn.addEventListener('click', () => { selected = btn.dataset.rsBp; renderAll(root); });
    });
  }

  function renderBody(root) {
    const body = root.querySelector('#rs-body');
    if (!body) return;
    const list = ensureBreakpoints(store.doc);
    if (!selected) selected = (list.find((b) => b.width === 390) || list[0] || {}).id || null;
    const bp = list.find((b) => b.id === selected);
    if (!bp) { body.hidden = true; return; }
    body.hidden = false;
    const title = root.querySelector('#rs-title');
    if (title) title.textContent = L(`معاينة ${label(bp)} — ${bp.width}px`, `${label(bp)} preview — ${bp.width}px`);
    const preview = root.querySelector('#rs-preview');
    if (preview) {
      const res = renderBreakpoint(store.doc, bp.id, { scale: Math.min(1, 360 / bp.width) });
      if (res.ok) {
        preview.innerHTML = `<div class="small-note" style="margin-bottom:4px">${L('مقاس المعاينة', 'Preview size')}: <span dir="ltr">${res.canvas.width}×${res.canvas.height}</span></div>`;
        res.canvas.style.maxWidth = '100%';
        res.canvas.style.borderRadius = '10px';
        res.canvas.style.border = '1px solid var(--line)';
        preview.appendChild(res.canvas);
      } else {
        preview.innerHTML = `<p class="small-note">${L('مش قادر أرسم المعاينة.', 'Could not render the preview.')}</p>`;
      }
    }
    const audit = auditBreakpoint(store.doc, bp.id);
    const rows = root.querySelector('#rs-audit');
    if (rows) {
      if (!audit.ok) {
        rows.innerHTML = '';
      } else if (!audit.overflow.length && !audit.tiny.length) {
        rows.innerHTML = `<li><span>${L('مفيش حاجة خارجة عن العرض', 'Nothing falls outside the width')}</span><span class="small-note">${L(`${audit.layers} طبقة مفحوصة على ${audit.width}px`, `${audit.layers} layers checked at ${audit.width}px`)}</span></li>`;
      } else {
        rows.innerHTML = audit.overflow.map((o) => `<li><span>${esc(o.name)}</span><span class="small-note">${L('خارج العرض بـ', 'outside by')} <span dir="ltr">${o.over}px</span> <span dir="ltr">(x ${o.x} · w ${o.w})</span></span></li>`).join('') +
          audit.tiny.map((t) => `<li><span>${esc(t.name)}</span><span class="small-note">${L('نص صغير', 'small text')} <span dir="ltr">${t.size}px</span></span></li>`).join('');
      }
    }
    const state = root.querySelector('#rs-state');
    if (state) state.textContent = L(`${audit.overflow?.length || 0} طبقة خارج العرض · ${audit.tiny?.length || 0} نص تحت ١٢px · ${audit.layers} طبقة.`, `${audit.overflow?.length || 0} layers outside the width · ${audit.tiny?.length || 0} text under 12px · ${audit.layers} layers.`);
  }

  function renderAll(root) { renderList(root); renderBody(root); }

  function bind(root) {
    renderAll(root);
    root.querySelector('#rs-add')?.addEventListener('click', () => {
      const input = root.querySelector('#rs-width');
      const res = addBreakpoint(store.doc, input?.value);
      const state = root.querySelector('#rs-state');
      if (!res.ok) {
        if (state) state.textContent = res.reason === 'exists' ? L('العرض ده موجود كأصل.', 'That width already exists.') : L('عرض غير صالح (٢٠٠ لـ٥٠٠٠).', 'Invalid width (200 to 5000).');
        return;
      }
      store.commit('breakpoint-add', { coalesce: false });
      selected = res.breakpoint.id;
      if (input) input.value = '';
      renderAll(root);
    });
    root.querySelector('#rs-refit')?.addEventListener('click', () => {
      const res = autoRefit(store, selected);
      const out = root.querySelector('#rs-result');
      if (!res.ok) { if (out) out.textContent = L('مش قادر أحاذي.', 'Could not auto-fit.'); return; }
      if (out) out.textContent = L(`اتحاذى ${res.changed} طبقة بمقياس ${res.scale} لعرض ${res.width}px${res.clamped ? `، و${res.clamped} طبقة اتزحزحت جوّه العرض` : ''}.`, `${res.changed} layers fitted at scale ${res.scale} for ${res.width}px${res.clamped ? `, ${res.clamped} pulled back inside the width` : ''}.`);
      renderAll(root);
    });
    root.querySelector('#rs-capture')?.addEventListener('click', () => {
      const res = captureOverride(store, selected);
      const out = root.querySelector('#rs-result');
      if (out) out.textContent = res.ok
        ? L(`اتحفظ تخطيط ${res.layers} طبقة للنقطة دي.`, `Saved the layout of ${res.layers} layers for this breakpoint.`)
        : L('مش قادر أحفظ التخطيط.', 'Could not save the layout.');
      renderAll(root);
    });
    root.querySelector('#rs-audit-btn')?.addEventListener('click', () => { renderAll(root); });
    root.querySelector('#rs-export')?.addEventListener('click', () => {
      const bp = (store.doc.breakpoints || []).find((b) => b.id === selected);
      const derived = deriveDoc(store.doc, selected);
      if (!bp || !derived) return;
      const full = renderBreakpoint(store.doc, selected, { scale: 1 });
      if (!full.ok) return;
      const url = full.canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = safeFileName(`${store.doc.name || 'design'}-${bp.width}`, 'png');
      a.click();
      const out = root.querySelector('#rs-result');
      if (out) out.textContent = L(`اتصدّر بعرض ${full.width}px وارتفاع ${full.height}px.`, `Exported at ${full.width}px wide, ${full.height}px tall.`);
    });
  }

  return { title: L('التصميم المتجاوب', 'Responsive design'), html, bind };
}
