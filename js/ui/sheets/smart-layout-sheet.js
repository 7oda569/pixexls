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

  const selected = () => store.selectionIds().map((id) => findLayer(store.doc, id)).filter((l) => l && !l.locked);

  const html = `
    <div class="group">
      <div class="row wrap" id="sl-modes">
        <button class="chip${mode === 'row' ? ' on' : ''}" data-mode="row">${t('slRow')}</button>
        <button class="chip${mode === 'column' ? ' on' : ''}" data-mode="column">${t('slColumn')}</button>
        <button class="chip${mode === 'grid' ? ' on' : ''}" data-mode="grid">${t('slGrid')}</button>
        <button class="chip${mode === 'distribute' ? ' on' : ''}" data-mode="distribute">${t('slDistribute')}</button>
      </div>
    </div>
    <div class="group">
      <div class="row"><span class="lbl">${t('slGap')}</span>
        <input type="number" id="sl-gap" min="0" max="400" value="${gap}" style="width:80px"></div>
      <div class="row"><span class="lbl">${t('slPadding')}</span>
        <input type="number" id="sl-pad" min="0" max="600" value="${padding}" style="width:80px"></div>
      <div class="row" id="sl-cols-row"${mode === 'grid' ? '' : ' hidden'}><span class="lbl">${t('slColumns')}</span>
        <input type="number" id="sl-cols" min="0" max="12" value="${columns}" style="width:80px">
        <span class="hint">${t('slColumnsAuto')}</span></div>
    </div>
    <div class="group">
      <div class="hint" id="sl-status"></div>
      <div class="row">
        <button class="btn primary" id="sl-apply">${t('slApply')}</button>
        <button class="btn" id="sl-clear">${t('slClear')}</button>
      </div>
    </div>`;

  const bind = (root) => {
    const status = root.querySelector('#sl-status');
    const colsRow = root.querySelector('#sl-cols-row');
    const gapIn = root.querySelector('#sl-gap');
    const padIn = root.querySelector('#sl-pad');
    const colsIn = root.querySelector('#sl-cols');
    const say = (msg) => { if (status) status.textContent = msg; };

    const refreshCount = () => {
      const n = selected().length;
      say(n >= 2 ? t('slSelectedCount').replace('{n}', String(n))
        : t('slNeedTwo'));
    };
    refreshCount();

    root.querySelectorAll('#sl-modes [data-mode]').forEach((b) => b.addEventListener('click', () => {
      mode = b.dataset.mode;
      root.querySelectorAll('#sl-modes [data-mode]').forEach((x) => x.classList.toggle('on', x === b));
      if (colsRow) colsRow.hidden = mode !== 'grid';
    }));

    const readNumbers = () => {
      gap = Math.max(0, Math.round(Number(gapIn.value) || 0));
      padding = Math.max(0, Math.round(Number(padIn.value) || 0));
      columns = Math.max(0, Math.min(12, Math.round(Number(colsIn.value) || 0)));
    };

    root.querySelector('#sl-apply')?.addEventListener('click', () => {
      const layers = selected();
      if (layers.length < 2) { say(t('slNeedTwo')); return; }
      readNumbers();
      const rects = layers.map((l) => ({ id: l.id, x: l.x, y: l.y, w: l.w, h: l.h }));
      const opts = {
        mode: mode === 'distribute' ? 'row' : mode,
        distribute: mode === 'distribute',
        gap, padding, columns,
        width: store.doc.width, height: store.doc.height, rtl: true, align: 'center'
      };
      const planned = plan(rects, opts);
      planned.forEach((r) => store.updateLayer(r.id, { x: r.x, y: r.y }, { commit: false, label: 'smart-layout' }));
      store.doc.smartLayout = layoutFrom({ rects, ...opts });
      store.commit('smart-layout', { coalesce: false });
      const over = overflow(planned, { width: store.doc.width, height: store.doc.height });
      say(over.overX || over.overY
        ? t('slOverflow').replace('{x}', String(Math.round(over.overX))).replace('{y}', String(Math.round(over.overY)))
        : t('slDone').replace('{n}', String(planned.length)));
      store.bus.emit('doc:changed', store.doc);
    });

    root.querySelector('#sl-clear')?.addEventListener('click', () => {
      if (!store.doc.smartLayout) { say(t('slNoLayout')); return; }
      delete store.doc.smartLayout;
      store.commit('smart-layout-clear', { coalesce: false });
      say(t('slCleared'));
    });
  };

  return { title: t('smartLayout'), html, bind };
}
