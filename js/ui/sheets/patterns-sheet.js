// Design pattern library panel (req. 244): ready layouts that land on the canvas as real, named,
// editable layers — with the count they add and one undo to take them back.
import { getLang } from '../../core/i18n.js';
import { PATTERNS, insertPattern, previewPattern } from '../../engines/pattern-library.js';
import { flatten } from '../../engines/export-engine.js';

export function patternsSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const CATS = [
    { id: 'all', ar: 'الكل', en: 'All' },
    { id: 'layout', ar: 'تخطيط', en: 'Layout' },
    { id: 'navigation', ar: 'تنقل', en: 'Navigation' },
    { id: 'forms', ar: 'نماذج', en: 'Forms' }
  ];
  let cat = 'all';

  const html = `
    <div class="group">
      <h3>${L('مكتبة الأنماط', 'Pattern library')}</h3>
      <p class="small-note">${L('كل نمط بيتحول لطبقات حقيقية بأسمائها على مقاس مستندك — تعدّلها زي أي طبقة، وتراجع واحد بيرجّعها كلها.', 'Each pattern becomes real, named layers sized to your document — editable like any layer, and one undo takes the whole thing back.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px" id="pt-cats"></div>
      <div class="small-note" id="pt-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <div id="pt-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:10px"></div>
    </div>`;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function render(root) {
    const cats = root.querySelector('#pt-cats');
    if (cats) {
      cats.innerHTML = CATS.map((c) => `<button class="btn${cat === c.id ? ' primary' : ''}" data-pt-cat="${c.id}">${ar ? c.ar : c.en}</button>`).join('');
      cats.querySelectorAll('[data-pt-cat]').forEach((b) => b.addEventListener('click', () => { cat = b.dataset.ptCat; render(root); }));
    }
    const list = root.querySelector('#pt-list');
    if (!list) return;
    const shown = PATTERNS.filter((p) => cat === 'all' || p.cat === cat);
    list.innerHTML = shown.map((p) => `
      <div class="group" style="border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:0">
        <div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">
          <div data-pt-prev="${esc(p.id)}" style="flex:0 0 110px;max-width:110px"></div>
          <div style="flex:1 1 120px;min-width:0">
            <div style="font-weight:600">${esc(ar ? p.nameAr : p.nameEn)}</div>
            <p class="small-note" style="margin:6px 0">${esc(ar ? p.noteAr : p.noteEn)}</p>
            <button class="btn primary" data-pt-add="${esc(p.id)}">${L('أدخل النمط', 'Insert the pattern')}</button>
          </div>
        </div>
        <div data-pt-out="${esc(p.id)}"></div>
      </div>`).join('');
    // The card shows the pattern before it is pressed: same builders, same flatten path as the real
    // insert. Choosing from a name alone meant picking blind.
    list.querySelectorAll('[data-pt-prev]').forEach((box) => {
      const prev = previewPattern(store, box.dataset.ptPrev, 132);
      if (!prev) return;
      const { canvas, w, h } = prev;
      canvas.style.maxWidth = '100%';
      canvas.style.borderRadius = '10px';
      canvas.style.border = '1px solid var(--line)';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', L('معاينة النمط', 'Pattern preview'));
      box.appendChild(canvas);
      // The size it really occupies on the canvas, so a wide band is not mistaken for the whole page.
      const cap = document.createElement('div');
      cap.className = 'small-note';
      cap.style.cssText = 'margin-top:4px;font-size:10px;text-align:center';
      cap.dir = 'ltr';
      cap.textContent = `${w}×${h}`;
      box.appendChild(cap);
    });
    list.querySelectorAll('[data-pt-add]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = insertPattern(store, b.dataset.ptAdd);
        // The answer goes right under the button that was pressed, inside the card the eye is already
        // on: the list is long enough that a line at the bottom of the sheet is off screen.
        const out = list.querySelector(`[data-pt-out="${b.dataset.ptAdd}"]`);
        if (!out) return;
        const msg = res.ok
          ? L(`اتضاف ${res.added} طبقة (${res.before} → ${res.after}). تراجع واحد بيرجّعهم.`, `${res.added} layers added (${res.before} → ${res.after}). One undo takes them back.`)
          : L('مش قادر أضيف النمط ده.', 'Could not insert that pattern.');
        out.innerHTML = `<div class="small-note" role="status" aria-live="polite" style="margin-top:6px">${esc(msg)}</div>`;
        // The sheet covers the canvas, so the pattern is shown here as real pixels of the layers that
        // were just added — otherwise "it worked" is a sentence with nothing behind it.
        if (!res.ok) return;
        try {
          const ids = new Set(res.layers.map((l) => l.id));
          const temp = { ...store.doc, background: 'transparent', backgroundColor: 'transparent', layers: store.doc.layers.filter((l) => ids.has(l.id)) };
          const canvas = flatten(temp, { opaque: false, scale: Math.min(1, 300 / Math.max(1, store.doc.width)) });
          const box = document.createElement('div');
          box.style.marginTop = '8px';
          box.innerHTML = `<div class="small-note" style="margin-bottom:4px">${L('اللي اتضاف فعلًا', 'What was actually added')}</div>`;
          canvas.style.maxWidth = '100%';
          canvas.style.borderRadius = '10px';
          canvas.style.border = '1px solid var(--line)';
          box.appendChild(canvas);
          out.appendChild(box);
          // Bring the answer into view: the card that was pressed can sit at the bottom edge, and a
          // confirmation nobody sees is the same as no confirmation.
          out.scrollIntoView({ block: 'center' });
        } catch { /* the count line above is still the answer */ }
      });
    });
    const state = root.querySelector('#pt-state');
    if (state) state.textContent = L(`${shown.length} نمط من ${PATTERNS.length} · مقاس المستند ${store.doc.width}×${store.doc.height}px.`, `${shown.length} of ${PATTERNS.length} patterns · document ${store.doc.width}×${store.doc.height}px.`);
  }

  function bind(root) { render(root); }

  return { title: L('مكتبة الأنماط', 'Pattern library'), html, bind };
}
