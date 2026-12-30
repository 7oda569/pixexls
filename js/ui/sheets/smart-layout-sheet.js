// Smart Layout panel (req. 49): arrange the selection into a row, a column, a grid or an equal-gap
// row, and remember the arrangement so it can be replayed when the artboard changes size.
// The geometry lives in engines/smart-layout.js; this file only collects numbers and applies them.
import { t } from '../../core/i18n.js';
import { findLayer } from '../../engines/layer-engine.js';
import { plan, layoutFrom, overflow } from '../../engines/smart-layout.js';

export function smartLayoutSheet(store) {
  const doc = store.doc;
  const saved = doc?.smartLayout || null;
  let mode = saved?.mode === 'stack' ? 'row' : (saved?.mode || 'grid');
  let gap = saved?.gap ?? 24;
  let padding = saved?.padding ?? Math.round(Math.min(doc?.width || 1080, doc?.height || 1920) * 0.04);
  let columns = saved?.columns ?? 0;

  // A backdrop (a layer that already covers the whole artboard) is not part of the arrangement: moving
  // it would drag the background off-centre, which is what happened on the first version.
  const isBackdrop = (l) => l && l.x <= 0 && l.y <= 0 && l.w >= (store.doc.width - 1) && l.h >= (store.doc.height - 1);
  const selected = () => {
    const ids = new Set(store.selectionIds());
    // Panel order, exactly as the layers panel draws it: it lists the stack top-first, so the first
    // card the user sees is the first item of the arrangement (the rightmost in a row).
    return [...store.doc.layers].reverse().filter((l) => ids.has(l.id) && !l.locked && !isBackdrop(l));
  };

  const html = `
    <div class="group">
      <div class="row wrap" id="slx-modes">
        <button class="chip${mode === 'row' ? ' on' : ''}" data-mode="row">${t('slRow')}</button>
        <button class="chip${mode === 'column' ? ' on' : ''}" data-mode="column">${t('slColumn')}</button>
        <button class="chip${mode === 'grid' ? ' on' : ''}" data-mode="grid">${t('slGrid')}</button>
        <button class="chip${mode === 'distribute' ? ' on' : ''}" data-mode="distribute">${t('slDistribute')}</button>
      </div>
    </div>
    <div class="group">
      <div class="row"><span class="lbl">${t('slGap')}</span>
        <input type="number" id="slx-gap" min="0" max="400" value="${gap}" style="width:80px"></div>
      <div class="row"><span class="lbl">${t('slPadding')}</span>
        <input type="number" id="slx-pad" min="0" max="600" value="${padding}" style="width:80px"></div>
      <div class="row" id="slx-cols-row"${mode === 'grid' ? '' : ' hidden'}><span class="lbl">${t('slColumns')}</span>
        <input type="number" id="slx-cols" min="0" max="12" value="${columns}" style="width:80px">
        <span class="hint">${t('slColumnsAuto')}</span></div>
    </div>
    <div class="group">
      <div class="hint" id="slx-status"></div>
      <div class="row">
        <button class="btn primary" id="slx-apply">${t('slApply')}</button>
        <button class="btn" id="slx-clear">${t('slClear')}</button>
      </div>
    </div>`;

  const bind = (root) => {
    const status = root.querySelector('#slx-status');
    const colsRow = root.querySelector('#slx-cols-row');
    const gapIn = root.querySelector('#slx-gap');
    const padIn = root.querySelector('#slx-pad');
    const colsIn = root.querySelector('#slx-cols');
    const say = (msg) => { if (status) status.textContent = msg; };

    const refreshCount = () => {
      const n = selected().length;
      say(n >= 2 ? t('slSelectedCount').replace('{n}', String(n))
        : t('slNeedTwo'));
    };
    refreshCount();

    root.querySelectorAll('#slx-modes [data-mode]').forEach((b) => b.addEventListener('click', () => {
      mode = b.dataset.mode;
      root.querySelectorAll('#slx-modes [data-mode]').forEach((x) => x.classList.toggle('on', x === b));
      if (colsRow) colsRow.hidden = mode !== 'grid';
    }));

    const readNumbers = () => {
      gap = Math.max(0, Math.round(Number(gapIn.value) || 0));
      padding = Math.max(0, Math.round(Number(padIn.value) || 0));
      columns = Math.max(0, Math.min(12, Math.round(Number(colsIn.value) || 0)));
    };

    root.querySelector('#slx-apply')?.addEventListener('click', () => {
      const layers = selected();
      if (layers.length < 2) { say(t('slNeedTwo')); return; }
      readNumbers();
      const rects = layers.map((l) => ({ id: l.id, x: l.x, y: l.y, w: l.w, h: l.h }));
      const order = layers.map((l) => l.id);
      const opts = {
        mode: mode === 'distribute' ? 'row' : mode,
        distribute: mode === 'distribute',
        gap, padding, columns, order,
        width: store.doc.width, height: store.doc.height, rtl: true, align: 'center'
      };
      const planned = plan(rects, opts);
      const over = overflow(planned, { width: store.doc.width, height: store.doc.height });
      if (over.overX > 0 || over.overY > 0) {
        // Nothing is applied when it would leave the artboard: the panel says what to change instead.
        say(t('slStillOver').replace('{x}', String(Math.round(over.overX))).replace('{y}', String(Math.round(over.overY))));
        return;
      }
      const scale = planned.find((r) => r.scaled)?.scaled || 1;
      planned.forEach((r) => store.updateLayer(r.id, { x: r.x, y: r.y, ...(r.scaled ? { w: r.w, h: r.h } : {}) }, { commit: false, label: 'smart-layout' }));
      // The layout stores the ORIGINAL sizes, never the scaled ones. Storing scaled sizes made every
      // resize round-trip multiply the fit factor again, so 1080 → 9000 → 1080 came back at 13% of the
      // artwork (review, 29 Dec). From the originals, every size is computed fresh each time.
      store.doc.smartLayout = layoutFrom({ rects, ...opts });
      store.commit('smart-layout', { coalesce: false });
      say(scale < 1
        ? t('slScaled').replace('{n}', String(planned.length)).replace('{p}', String(Math.round(scale * 100)))
        : t('slDone').replace('{n}', String(planned.length)));
      store.bus.emit('doc:changed', store.doc);
    });

    root.querySelector('#slx-clear')?.addEventListener('click', () => {
      if (!store.doc.smartLayout) { say(t('slNoLayout')); return; }
      delete store.doc.smartLayout;
      store.commit('smart-layout-clear', { coalesce: false });
      say(t('slCleared'));
    });
  };

  return { title: t('smartLayout'), html, bind };
}
