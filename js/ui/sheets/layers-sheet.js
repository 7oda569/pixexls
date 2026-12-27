// Layers panel: add / select / reorder / hide / lock / opacity / blend / rename / delete.
import { t } from '../../core/i18n.js';
import { esc, slider, bindSlider, select } from '../ui-kit.js';
import { BLEND_MODES } from '../../engines/layer-engine.js';
import { layerBitmap } from '../../engines/render-engine.js';

function thumbFor(layer) {
  try {
    const bmp = layerBitmap(layer);
    if (!bmp) return '';
    const c = document.createElement('canvas');
    c.width = 34; c.height = 34;
    const ctx = c.getContext('2d');
    const r = Math.min(34 / bmp.width, 34 / bmp.height);
    const w = bmp.width * r, h = bmp.height * r;
    ctx.drawImage(bmp, (34 - w) / 2, (34 - h) / 2, w, h);
    return c.toDataURL('image/png');
  } catch { return ''; }
}

export function layersSheet(store) {
  const doc = store.doc;
  const active = store.active;
  const rows = [...doc.layers].reverse().map((layer) => {
    const realIndex = doc.layers.findIndex((l) => l.id === layer.id);
    return `<div class="layer-item ${layer.id === doc.activeLayerId ? 'active' : ''}" data-id="${layer.id}" data-index="${realIndex}">
      <div class="drag-handle" data-drag="1">⠿</div>
      <img class="layer-thumb" src="${thumbFor(layer)}" alt="">
      <div class="layer-meta">
        <div class="layer-name">${esc(layer.name)}</div>
        <div class="layer-sub">${layer.smartId ? 'Smart · ' : ''}${esc(t(layer.type))} · ${Math.round(layer.opacity * 100)}%${layer.blend !== 'normal' ? ` · ${esc(layer.blend)}` : ''}</div>
      </div>
      <div class="layer-btns">
        <button class="mini-btn ${layer.visible ? 'on' : ''}" data-act="visible" title="${t('visible')}">
          <svg viewBox="0 0 24 24">${layer.visible ? '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M3 3l18 18"/><path d="M2 12s3.5-7 10-7c2 0 3.7.7 5.2 1.7M22 12s-3.5 7-10 7c-2 0-3.7-.7-5.2-1.7"/>'}</svg>
        </button>
        <button class="mini-btn ${layer.locked ? 'on' : ''}" data-act="lock" title="${t('locked')}">
          <svg viewBox="0 0 24 24">${layer.locked ? '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>' : '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7-2.6"/>'}</svg>
        </button>
        <button class="mini-btn" data-act="up" title="${t('up')}"><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
        <button class="mini-btn" data-act="down" title="${t('down')}"><svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>
        <button class="mini-btn" data-act="dup" title="${t('duplicateLayer')}"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 5H6a1 1 0 0 0-1 1v9"/></svg></button>
        <button class="mini-btn" data-act="del" title="${t('deleteLayer')}"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>
      </div>
    </div>`;
  }).join('');

  const html = `<div class="group">
      <div class="row wrap">
        <button class="chip" data-add="raster">${t('addRaster')}</button>
        <button class="chip" data-add="text">${t('addText')}</button>
        <button class="chip" data-add="shape">${t('addShape')}</button>
        <button class="chip" data-add="image">${t('addImage')}</button>
        <button class="chip" data-add="path">${t('pen')}</button>
        <button class="chip" id="layer-merge">${t('mergeDown')}</button>
        <button class="chip" id="layer-flatten">${t('flatten')}</button>
      </div>
    </div>
    <div class="layer-list" id="layer-list">${rows || `<p class="small-note">${t('noLayer')}</p>`}</div>
    ${active && active.ops?.some((o) => o.type === 'image') ? `<div class="group">
      <h3>${t('smartObject')}</h3>
      <div class="row wrap">
        ${active.smartId
          ? `<span class="badge ok">Smart</span>
             <button class="chip" id="smart-replace">${t('replaceSource')}</button>
             <button class="chip" id="smart-reset">${t('resetTransform')}</button>
             <button class="chip" id="smart-detach">${t('detachSmart')}</button>`
          : `<button class="chip" id="smart-make">${t('makeSmart')}</button>`}
      </div>
      <p class="small-note">${t('smartHint')}</p>
    </div>` : ''}
    ${active ? `<div class="group">
      <div class="field"><span class="lbl">${t('rename')}</span>
        <input type="text" id="layer-rename" value="${esc(active.name)}" maxlength="60"></div>
      ${slider({ id: 'layer-opacity', label: t('opacity'), value: Math.round(active.opacity * 100), min: 0, max: 100, step: 1 })}
      <div class="field"><span class="lbl">${t('blendMode')}</span>
        ${select({ id: 'layer-blend', options: BLEND_MODES.map((b) => ({ value: b, label: t(b.replace(/-([a-z])/g, (m, c) => c.toUpperCase())) || b })), value: active.blend })}
      </div>
    </div>` : ''}`;

  function bind(root, rerender) {
    root.querySelectorAll('[data-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.add;
        if (kind === 'image') { root.dispatchEvent(new CustomEvent('pick-image', { bubbles: true })); return; }
        store.addLayer(kind);
        rerender();
      });
    });
    root.querySelectorAll('.layer-item').forEach((row) => {
      const id = row.dataset.id;
      row.addEventListener('click', (e) => {
        if (e.target.closest('[data-act]')) return;
        store.setActiveLayer(id);
        rerender();
      });
      row.querySelectorAll('[data-act]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const layer = store.doc.layers.find((l) => l.id === id);
          if (!layer) return;
          const act = btn.dataset.act;
          if (act === 'visible') store.updateLayer(id, { visible: !layer.visible }, { label: 'layer-visible', coalesce: false });
          if (act === 'lock') store.updateLayer(id, { locked: !layer.locked }, { label: 'layer-lock', coalesce: false });
          if (act === 'up') store.nudgeLayer(id, 'up');
          if (act === 'down') store.nudgeLayer(id, 'down');
          if (act === 'dup') store.duplicateLayerById(id);
          if (act === 'del') store.deleteLayer(id);
          rerender();
        });
      });
    });
    // Drag to reorder: pointer-based so it works with a finger, not only a mouse.
    let dragRow = null;
    root.querySelectorAll('.layer-item').forEach((row) => {
      const handle = row.querySelector('[data-drag]');
      handle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        dragRow = row;
        row.classList.add('dragging');
        const move = (ev) => {
          const target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.layer-item');
          if (!target || target === dragRow) return;
          const list = root.querySelector('#layer-list');
          if (!list) return;
          const rows = [...list.querySelectorAll('.layer-item')];
          const from = rows.indexOf(dragRow), to = rows.indexOf(target);
          if (from < 0 || to < 0) return;
          if (from < to) target.after(dragRow); else target.before(dragRow);
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          row.classList.remove('dragging');
          const list = root.querySelector('#layer-list');
          const ordered = [...list.querySelectorAll('.layer-item')];
          const newIds = ordered.map((r) => r.dataset.id).reverse();
          dragRow = null;
          store.setLayerOrder(newIds);
          rerender();
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });
    });

    const mergeBtn = root.querySelector('#layer-merge');
    if (mergeBtn) {
      mergeBtn.addEventListener('click', () => {
        const res = store.mergeDown();
        store.bus.emit('toast', res.ok ? 'merged' : (res.reason || 'noLayerBelow'));
        rerender();
      });
    }
    const flattenBtn = root.querySelector('#layer-flatten');
    if (flattenBtn) {
      flattenBtn.addEventListener('click', () => {
        const res = store.flattenLayers();
        store.bus.emit('toast', res.ok ? 'flattened' : (res.reason || 'nothingToFlatten'));
        rerender();
      });
    }

    const makeSmart = root.querySelector('#smart-make');
    if (makeSmart) {
      makeSmart.addEventListener('click', () => {
        const res = store.makeSmart(active.id);
        store.bus.emit('toast', res.ok ? 'smartDone' : (res.reason || 'noLayer'));
        rerender();
      });
    }
    const replaceBtn = root.querySelector('#smart-replace');
    if (replaceBtn) {
      replaceBtn.addEventListener('click', () => {
        root.dispatchEvent(new CustomEvent('pick-image', { bubbles: true, detail: { mode: 'replace' } }));
      });
    }
    const resetBtn = root.querySelector('#smart-reset');
    if (resetBtn) resetBtn.addEventListener('click', () => { store.resetSmart(active.id); rerender(); });
    const detachBtn = root.querySelector('#smart-detach');
    if (detachBtn) detachBtn.addEventListener('click', () => { store.detachSmart(active.id); rerender(); });

    const rename = root.querySelector('#layer-rename');
    if (rename && active) {
      rename.addEventListener('input', () => {
        store.updateLayer(active.id, { name: rename.value.slice(0, 60) }, { label: 'rename' });
        const row = root.querySelector(`.layer-item[data-id="${active.id}"] .layer-name`);
        if (row) row.textContent = rename.value;
      });
    }
    if (active) {
      bindSlider(root, 'layer-opacity', (v) => store.updateLayer(active.id, { opacity: v / 100 }, { label: 'layer-opacity' }));
      const blend = root.querySelector('#layer-blend');
      if (blend) blend.addEventListener('change', () => store.updateLayer(active.id, { blend: blend.value }, { label: 'layer-blend', coalesce: false }));
    }
  }

  return { title: t('layers'), html, bind };
}
