// Layers panel: add / select / reorder / hide / lock / opacity / blend / rename / delete.
import { t, getLang } from '../../core/i18n.js';
import { describeControl } from '../../engines/retouch-units.js';
import { allPresets, savePreset, removePreset, findPreset, presetPatch } from '../../engines/effect-presets.js';

// The panel rebuilds itself after every action, so the last result message lives outside the render.
let fxPresetNote = '';
import { esc, slider, bindSlider, bindDesc, select } from '../ui-kit.js';

// Arabic-first copy for the newer effect rows; the rest of this panel uses inline ternaries.
const L = (a, e) => (getLang() === 'ar' ? a : e);
import { BLEND_MODES } from '../../engines/layer-engine.js';

// The four non-separable modes need their own labels: `hue`/`saturation`/`color` are also adjustment
// names, and reusing those keys would print the adjustment label in the blend list.
const BLEND_LABEL = { hue: 'hueBlend', saturation: 'saturationBlend', color: 'colorBlend', luminosity: 'luminosityBlend' };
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

export function layersSheet(store, { compact = false } = {}) {
  const doc = store.doc;
  const active = store.active;
  const groups = doc.groups || [];
  const filter = store.layersFilter || { query: '', kind: 'all' };
  // The dock and the layers sheet can both be on screen; ids are scoped so neither steals the other's.
  const pid = compact ? 'dock-' : '';
  const counts = store.layerFilterCounts();
  const matches = (layer) => store.layerMatchesFilter(layer, filter);
  const findGroup = (id) => groups.find((g) => g.id === id) || null;

  const layerRow = (layer, inGroup) => {
    const realIndex = doc.layers.findIndex((l) => l.id === layer.id);
    const picked = store.isLayerSelected(layer.id);
    return `<div class="layer-item ${inGroup ? 'in-group' : ''} ${layer.id === doc.activeLayerId ? 'active' : ''} ${picked ? 'picked' : ''}" data-id="${layer.id}" data-index="${realIndex}" tabindex="0" role="option" aria-selected="${layer.id === doc.activeLayerId}">
      <div class="drag-handle" data-drag="1" aria-hidden="true">${picked ? '✓' : '⠿'}</div>
      <canvas class="layer-thumb" width="34" height="34" data-thumb="${layer.id}"></canvas>
      <div class="layer-meta">
        <div class="layer-name">${esc(layer.name)}</div>
        <div class="layer-sub">${layer.smartId ? 'Smart · ' : ''}${esc(t(layer.type))} · ${Math.round((layer.opacity == null ? 1 : layer.opacity) * 100)}%${layer.blend !== 'normal' ? ` · ${esc(layer.blend)}` : ''}</div>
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
        <button class="mini-btn" data-act="copy" title="${t('copyLayerToPages')}"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="12" height="14" rx="2"/><path d="M9 18h9a2 2 0 0 0 2-2V8"/></svg></button>
        <button class="mini-btn" data-act="dup" title="${t('duplicateLayer')}"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 5H6a1 1 0 0 0-1 1v9"/></svg></button>
        <button class="mini-btn" data-act="del" title="${t('deleteLayer')}"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>
      </div>
    </div>`;
  };

  const groupHeader = (group) => {
    const count = doc.layers.filter((l) => l.group === group.id && matches(l)).length;
    return `<div class="layer-group ${group.visible ? '' : 'off'}" data-gid="${group.id}">
      <button class="mini-btn" data-gact="collapse" title="${group.collapsed ? t('expandGroup') : t('collapseGroup')}">
        <svg viewBox="0 0 24 24">${group.collapsed ? '<path d="M9 6l6 6-6 6"/>' : '<path d="M6 9l6 6 6-6"/>'}</svg>
      </button>
      <span class="folder-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
      </span>
      <div class="layer-meta">
        <div class="layer-name">${esc(group.name)}</div>
        <div class="layer-sub">${count} ${t('layersCount')} · ${L('شفافية', 'opacity')} ${Math.round((group.opacity == null ? 1 : group.opacity) * 100)}%${group.blend && group.blend !== 'normal' ? ' · ' + group.blend : ''}</div>
      </div>
      <div class="layer-btns">
        <button class="mini-btn ${group.visible ? 'on' : ''}" data-gact="visible" title="${t('visible')}">
          <svg viewBox="0 0 24 24">${group.visible ? '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M3 3l18 18"/><path d="M2 12s3.5-7 10-7c2 0 3.7.7 5.2 1.7M22 12s-3.5 7-10 7c-2 0-3.7-.7-5.2-1.7"/>'}</svg>
        </button>
        <button class="mini-btn" data-gact="fade" title="${L('شفافية المجموعة', 'Group opacity')}">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>
        </button>
        <button class="mini-btn" data-gact="del" title="${t('ungroup')}"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>
      </div>
    </div>`;
  };

  // top-first list, with a folder header above each group's layers
  const rows = (() => {
    const seen = new Set();
    let out = '';
    for (const layer of [...doc.layers].reverse().filter(matches)) {
      if (layer.group) {
        const group = findGroup(layer.group);
        if (group && !seen.has(group.id)) {
          seen.add(group.id);
          out += groupHeader(group);
        }
        if (group && group.collapsed) continue;
        out += layerRow(layer, true);
      } else {
        out += layerRow(layer, false);
      }
    }
    return out;
  })();

  const html = `${compact ? '' : `<div class="group">
      <div class="row wrap">
        <button class="chip" data-add="raster">${t('addRaster')}</button>
        <button class="chip" data-add="text">${t('addText')}</button>
        <button class="chip" data-add="shape">${t('addShape')}</button>
        <button class="chip" data-add="image">${t('addImage')}</button>
        <button class="chip" data-add="path">${t('pen')}</button>
        <button class="chip" id="layer-merge">${t('mergeDown')}</button>
        <button class="chip" id="layer-flatten">${t('flatten')}</button>
        <button class="chip" id="layer-group-new">${t('newGroup')}</button>
        <button class="chip" id="layer-mask-sel" title="${L('يخفي اللي برّه التحديد — البكسلات مش بتتلمس', 'Hides what is outside the selection — the pixels are not touched')}">${L('ماسك من التحديد', 'Mask from selection')}</button>
        <span class="small-note" id="layer-mask-note"></span>
        <button class="chip" id="layer-paste" title="${t('pasteLayersHint')}">${t('pasteLayers')}${(store.readLayerClipboard() || { layers: [] }).layers.length ? ` (${store.readLayerClipboard().layers.length})` : ''}</button>
        ${store.pageCount() > 1 ? `<select id="layer-paste-page" title="${t('pastePageHint')}" style="max-width:150px">
          ${(store.doc.pages || []).map((p, i) => `<option value="${i}" ${i === (store.doc.activePage || 0) ? 'selected' : ''}>${t('pasteInto')} ${esc(p.name || `صفحة ${i + 1}`)}</option>`).join('')}
        </select>` : ''}
        <button class="chip ${store.multiSelectMode ? 'on' : ''}" id="layer-multi" title="${document.documentElement.lang === 'en' ? 'Shift+click on the canvas adds or removes a layer · Alt+click picks the layer underneath the active one' : 'Shift+ضغط على الكانفس بيضيف أو يشيل طبقة · Alt+ضغط بيختار الطبقة اللي تحت النشطة'}">${t('multiSelect')}</button>
        <button class="chip" id="layers-lock-all">${t('lockAll')}</button>
        <button class="chip" id="layers-unlock-all">${t('unlockAll')}</button>
        <button class="chip" id="layers-hide-all">${t('hideAll')}</button>
        <button class="chip" id="layers-show-all">${t('showAll')}</button>
      </div>
    </div>`}
    <div class="group">
      <input type="text" id="${pid}layer-search" class="grow" placeholder="${t('searchLayers')}" value="${esc(filter.query || '')}">
      <div class="row wrap" style="margin-top:8px">
        ${[['all', 'allLayers'], ['hidden', 'hiddenLayers'], ['locked', 'lockedLayers'], ['text', 'textLayers'], ['shape', 'shapeLayers'], ['image', 'imageLayers'], ['smart', 'smartLayers']]
          .map(([kind, label]) => `<button class="chip ${filter.kind === kind ? 'on' : ''}" data-filter="${kind}">${t(label)} (${counts[kind]})</button>`).join('')}
      </div>
      <p class="small-note">${t('showingLayers')}: ${doc.layers.filter(matches).length} / ${doc.layers.length}</p>
    </div>
    <p class="small-note" id="${pid}layer-kb-hint">${getLang() === 'ar' ? 'بالكيبورد: Tab للقائمة · أسهم للتنقل · Alt+سهم لترتيب الطبقة · Delete للحذف' : 'Keyboard: Tab to the list · arrows to move · Alt+arrow to reorder · Delete to remove'}</p>
    <div class="layer-list" id="${compact ? 'layer-list-side' : 'layer-list'}">${rows || `<p class="small-note">${filter.query || filter.kind !== 'all' ? t('noMatchingLayers') : t('noLayer')}</p>${!rows && (filter.query || filter.kind !== 'all') ? `<button class="chip" id="${pid}clear-filter">${t('clearFilter')}</button>` : ''}`}</div>
    ${(() => {
      const picked = store.selectedLayerIds.length;
      const targetLine = picked > 1
        ? (getLang() === 'ar' ? `المحاذاة على <b>حدود التحديد</b> (${picked} طبقات)` : `Aligning inside the <b>selection box</b> (${picked} layers)`)
        : (getLang() === 'ar' ? 'المحاذاة على <b>الكانفس</b> (طبقة واحدة)' : 'Aligning to the <b>canvas</b> (one layer)');
      return `<div class="group">
      <h3>${t('alignDistribute')}${picked > 1 ? ` (${picked})` : ''}</h3>
      <p class="small-note" id="${pid}align-target">${targetLine}</p>
      <div class="row wrap">
        <button class="chip" data-align="left">${t('alignLeft')}</button>
        <button class="chip" data-align="hcenter">${t('alignCenterH')}</button>
        <button class="chip" data-align="right">${t('alignRight')}</button>
        <button class="chip" data-align="top">${t('alignTop')}</button>
        <button class="chip" data-align="vcenter">${t('alignCenterV')}</button>
        <button class="chip" data-align="bottom">${t('alignBottom')}</button>
        <button class="chip" data-dist="h">${t('distributeH')}</button>
        <button class="chip" data-dist="v">${t('distributeV')}</button>
        <button class="chip" data-space="h" title="${getLang() === 'ar' ? 'مسافات متساوية بين الطبقات (مش المراكز)' : 'Equal gaps between the layers (not equal centres)'}">${getLang() === 'ar' ? 'مسافات متساوية ↔' : 'Equal gaps ↔'}</button>
        <button class="chip" data-space="v" title="${getLang() === 'ar' ? 'مسافات متساوية بين الطبقات (مش المراكز)' : 'Equal gaps between the layers (not equal centres)'}">${getLang() === 'ar' ? 'مسافات متساوية ↕' : 'Equal gaps ↕'}</button>
        <button class="chip" data-clip="below">قص للطبقة اللي تحتها</button>
        <button class="chip" data-clip="clear">شيل القص</button>
        <button class="chip" data-bool="union">اتحاد</button>
        <button class="chip" data-bool="subtract">طرح</button>
        <button class="chip" data-bool="intersect">تقاطع</button>
        <button class="chip" id="${pid}layers-front">${t('bringToFront')}</button>
        <button class="chip" id="${pid}layers-back">${t('sendToBack')}</button>
        <button class="chip" id="${pid}sel-all-layers">${t('selectAllLayers')}</button>
        <button class="chip" id="${pid}sel-clear-layers">${t('clearSelection')}</button>
      </div>
      <p class="small-note">${t('alignHint')}</p>
    </div>`;
    })()}
    ${!compact && active && active.ops?.some((o) => o.type === 'image') ? `<div class="group">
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
    ${!compact && active ? `<div class="group">
      <div class="field"><span class="lbl">${t('group')}</span>
        ${select({
          id: 'layer-group',
          options: [{ value: '', label: t('noGroup') }].concat(groups.map((g) => ({ value: g.id, label: g.name }))),
          value: active.group || ''
        })}
      </div>
      ${active.group ? `<div class="field"><span class="lbl">${t('groupName')}</span>
        <input type="text" id="group-rename" value="${esc((findGroup(active.group) || {}).name || '')}" maxlength="60"></div>` : ''}
      <div class="field"><span class="lbl">${t('rename')}</span>
        <input type="text" id="layer-rename" value="${esc(active.name)}" maxlength="60"></div>
      ${slider({ desc: '', id: 'layer-opacity', label: t('opacity'), value: Math.round(active.opacity * 100), min: 0, max: 100, step: 1 })}
      <div class="field"><span class="lbl">${t('blendMode')}</span>
        ${select({ id: 'layer-blend', options: BLEND_MODES.map((b) => ({ value: b, label: t(BLEND_LABEL[b] || b.replace(/-([a-z])/g, (m, c) => c.toUpperCase())) || b })), value: active.blend })}
      </div>
    </div>` : ''}
    ${!compact && active ? `<div class="group">
      <h3>${t('layerEffects')}</h3>
      <div class="row wrap">
        <button class="chip ${active.effects?.shadow?.on ? 'on' : ''}" data-fx-toggle="shadow">${t('dropShadow')}</button>
        <button class="chip ${active.effects?.stroke?.on ? 'on' : ''}" data-fx-toggle="stroke">${t('outline')}</button>
        <button class="chip ${active.effects?.glow?.on ? 'on' : ''}" data-fx-toggle="glow">${t('outerGlow')}</button>
        <button class="chip ${active.effects?.overlay?.on ? 'on' : ''}" data-fx-toggle="overlay">${L('لون فوق', 'Colour overlay')}</button>
        <button class="chip ${active.effects?.gradientOverlay?.on ? 'on' : ''}" data-fx-toggle="gradientOverlay">${L('تدرّج فوق', 'Gradient overlay')}</button>
        <button class="chip ${active.effects?.innerShadow?.on ? 'on' : ''}" data-fx-toggle="innerShadow">${L('ظل جوّه', 'Inner shadow')}</button>
        <button class="chip ${active.effects?.bevel?.on ? 'on' : ''}" data-fx-toggle="bevel">${L('حفر بارز', 'Bevel & emboss')}</button>
        <button class="chip ${active.effects?.patternOverlay?.on ? 'on' : ''}" data-fx-toggle="patternOverlay">${L('نقشة فوق', 'Pattern overlay')}</button>
        <button class="chip ${active.effects?.satin?.on ? 'on' : ''}" data-fx-toggle="satin">${L('ساتان', 'Satin')}</button>
        <button class="chip" id="fx-reset">${t('resetEffects')}</button>
        ${active && !['raster', 'video'].includes(active.type) ? `<button class="chip" id="layer-rasterize" title="${t('rasterizeHint')}">${t('rasterize')}</button>` : ''}
        ${active && active.type === 'raster' ? `<button class="chip" id="layer-trim" title="${t('trimHint')}">${t('trimToContent')}</button>` : ''}
        ${active ? `<button class="chip" id="layer-cover" title="${t('coverHint')}">${t('coverCanvas')}</button>
        <button class="chip" id="layer-contain" title="${t('containHint')}">${t('containCanvas')}</button>` : ''}
        <button class="chip" id="style-copy" title="${t('copyStyleHint')}">${t('copyStyle')}</button>
        <button class="chip" id="style-paste" title="${t('pasteStyleHint')}">${t('pasteStyle')}${(store.readLayerStyle() ? ` (${store.readLayerStyle().from || '?'})` : '')}</button>
      </div>
      <div class="field"><span class="lbl">${t('dropShadow')}</span>
        <div class="row">
          <input type="color" id="fx-shadow-color" value="${active.effects?.shadow?.color || '#000000'}">
          <span class="lbl">${L('لون فوق الطبقة', 'Overlay colour')}</span>
          <input type="color" id="fx-overlay-color" value="${active.effects?.overlay?.color || '#e8b464'}">
          <span class="lbl">${L('تدرّج من/إلى', 'Gradient from/to')}</span>
          <input type="color" id="fx-grad-from" value="${active.effects?.gradientOverlay?.from || '#ffffff'}">
          <input type="color" id="fx-grad-to" value="${active.effects?.gradientOverlay?.to || '#000000'}">
          ${slider({ desc: '', id: 'fx-shadow-blur', label: t('blurAmount'), value: Math.round(active.effects?.shadow?.blur ?? 18), min: 0, max: 80, step: 1 })}
        </div>
        ${slider({ desc: '', id: 'fx-shadow-dy', label: t('offsetY'), value: Math.round(active.effects?.shadow?.dy ?? 12), min: -80, max: 80, step: 1 })}
        ${slider({ desc: '', id: 'fx-shadow-opacity', label: t('opacity'), value: Math.round((active.effects?.shadow?.opacity ?? 0.55) * 100), min: 0, max: 100, step: 1 })}
      </div>
      <div class="field"><span class="lbl">${t('outline')}</span>
        <div class="row">
          <input type="color" id="fx-stroke-color" value="${active.effects?.stroke?.color || '#ffffff'}">
          ${slider({ desc: '', id: 'fx-stroke-width', label: t('width'), value: Math.round(active.effects?.stroke?.width ?? 6), min: 1, max: 40, step: 1 })}
        </div>
      </div>
      <div class="field"><span class="lbl">${t('outerGlow')}</span>
        <div class="row">
          <input type="color" id="fx-glow-color" value="${active.effects?.glow?.color || '#e8b464'}">
          ${slider({ desc: '', id: 'fx-glow-blur', label: t('blurAmount'), value: Math.round(active.effects?.glow?.blur ?? 22), min: 0, max: 80, step: 1 })}
        </div>
        ${slider({ desc: '', id: 'fx-glow-opacity', label: t('opacity'), value: Math.round((active.effects?.glow?.opacity ?? 0.8) * 100), min: 0, max: 100, step: 1 })}
        ${slider({ desc: '', id: 'fx-inner-blur', label: L('ظل جوّه — نعومة', 'Inner shadow blur'), value: Math.round(active.effects?.innerShadow?.blur ?? 12), min: 0, max: 60, step: 1 })}
        ${slider({ desc: '', id: 'fx-inner-opacity', label: L('ظل جوّه — قوة', 'Inner shadow strength'), value: Math.round((active.effects?.innerShadow?.opacity ?? 0.7) * 100), min: 0, max: 100, step: 1 })}
        ${slider({ desc: '', id: 'fx-bevel-depth', label: L('حفر — عمق', 'Bevel depth'), value: Math.round(active.effects?.bevel?.depth ?? 6), min: 1, max: 30, step: 1 })}
        ${slider({ desc: '', id: 'fx-bevel-strength', label: L('حفر — قوة', 'Bevel strength'), value: Math.round((active.effects?.bevel?.strength ?? 0.75) * 100), min: 0, max: 100, step: 1 })}
        <div class="row"><span class="lbl">${L('نقشة', 'Pattern')}</span>
          <select class="input" id="fx-pattern-kind">
            ${['dots','lines','checks','cross'].map((k) => `<option value="${k}"${(active.effects?.patternOverlay?.pattern || 'dots') === k ? ' selected' : ''}>${k}</option>`).join('')}
          </select>
          <input type="color" id="fx-pattern-color" value="${active.effects?.patternOverlay?.color || '#ffffff'}">
        </div>
        ${slider({ desc: '', id: 'fx-pattern-scale', label: L('نقشة — مقاس', 'Pattern size'), value: Math.round(active.effects?.patternOverlay?.scale ?? 16), min: 4, max: 64, step: 1 })}
        ${slider({ desc: '', id: 'fx-pattern-opacity', label: L('نقشة — قوة', 'Pattern strength'), value: Math.round((active.effects?.patternOverlay?.opacity ?? 0.6) * 100), min: 0, max: 100, step: 1 })}
        ${slider({ desc: '', id: 'fx-satin-distance', label: L('ساتان — مسافة', 'Satin distance'), value: Math.round(active.effects?.satin?.distance ?? 12), min: 0, max: 60, step: 1 })}
        ${slider({ desc: '', id: 'fx-satin-opacity', label: L('ساتان — قوة', 'Satin strength'), value: Math.round((active.effects?.satin?.opacity ?? 0.5) * 100), min: 0, max: 100, step: 1 })}
      </div>
      <div class="row wrap" id="fx-presets" style="gap:4px;margin-top:6px">
        ${allPresets().map((p) => `<span class="row" style="gap:2px;align-items:center">
          <button class="chip" data-fx-preset="${p.id}" title="${p.builtin ? (getLang() === 'ar' ? 'ستايل جاهز' : 'Built-in style') : (getLang() === 'ar' ? 'ستايل محفوظ' : 'Saved style')}">${esc(p.name)}</button>
          ${p.builtin ? '' : `<button class="chip" data-fx-preset-del="${p.id}" title="احذف">✕</button>`}
        </span>`).join('')}
      </div>
      <div class="row wrap" style="gap:6px;margin-top:6px">
        <input class="text" id="fx-preset-name" placeholder="اسم ستايل التأثيرات" style="flex:1;min-width:140px" maxlength="40" />
        <button class="btn" id="fx-preset-save">احفظ التأثيرات كستايل</button>
      </div>
      <p class="small-note" id="fx-preset-note">${fxPresetNote}</p>
      <p class="small-note">${t('effectsHint')}</p>
    </div>` : ''}`;

  // Thumbnails cost one bitmap render per layer, and a 60-layer design made the panel take over a
  // second. They are painted when the row scrolls into view instead of all at once.
  const paintThumb = (canvas) => {
    if (!canvas || canvas.dataset.painted) return;
    const layer = doc.layers.find((l) => l.id === canvas.dataset.thumb);
    if (!layer) return;
    canvas.dataset.painted = '1';
    try {
      const bmp = layerBitmap(layer);
      if (!bmp) return;
      const ctx = canvas.getContext('2d');
      const r = Math.min(34 / bmp.width, 34 / bmp.height);
      const w = bmp.width * r, h = bmp.height * r;
      ctx.clearRect(0, 0, 34, 34);
      ctx.drawImage(bmp, (34 - w) / 2, (34 - h) / 2, w, h);
    } catch { /* a layer that cannot be read simply keeps an empty thumb */ }
  };

  function bind(root, rerender) {
    for (const id of ['layer-opacity','fx-shadow-blur','fx-shadow-dy','fx-shadow-opacity','fx-stroke-width','fx-glow-blur','fx-glow-opacity','fx-inner-blur','fx-inner-opacity','fx-bevel-depth','fx-bevel-strength','fx-pattern-scale','fx-pattern-opacity','fx-satin-distance','fx-satin-opacity']) {
      bindDesc(root, id, (v) => { const d = describeControl(id, v); return d ? { text: d.text, formula: d.formula } : ''; });
    }
    const thumbs = [...root.querySelectorAll('canvas[data-thumb]')];
    if (typeof IntersectionObserver === 'function') {
      const io = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          paintThumb(entry.target);
          io.unobserve(entry.target);
        }
      }, { rootMargin: '140px' });
      thumbs.forEach((c) => io.observe(c));
    } else {
      thumbs.forEach(paintThumb);
    }
    const edgeBtn = (sel, edge, toastKey) => {
      const btn = root.querySelector(sel);
      if (!btn) return;
      btn.addEventListener('click', () => {
        const res = store.moveLayersToEdge(null, edge);
        store.bus.emit('toast', res.ok ? toastKey : (res.reason || 'noLayer'), res.ok);
        rerender();
      });
    };
    const flipH = root.querySelector('#layer-flip-h');
    const flipV = root.querySelector('#layer-flip-v');
    if (flipH) flipH.addEventListener('click', () => { const r = store.flipLayer(null, 'h'); store.bus.emit('toast', r.ok ? 'layerFlipped' : (r.reason || 'noLayer'), r.ok); rerender(); });
    if (flipV) flipV.addEventListener('click', () => { const r = store.flipLayer(null, 'v'); store.bus.emit('toast', r.ok ? 'layerFlipped' : (r.reason || 'noLayer'), r.ok); rerender(); });
    edgeBtn(`#${pid}layers-front`, 'front', 'movedToFront');
    edgeBtn(`#${pid}layers-back`, 'back', 'movedToBack');
    const bulk = (id, flag, value, toastKey) => {
      const btn = root.querySelector(id);
      if (!btn) return;
      btn.addEventListener('click', () => {
        const res = store.setAllLayersFlag(flag, value);
        store.bus.emit('toast', res.ok ? (res.changed ? toastKey : 'nothingChanged') : (res.reason || 'noDoc'), res.ok);
        rerender();
      });
    };
    bulk('#layers-lock-all', 'locked', true, 'allLocked');
    bulk('#layers-unlock-all', 'locked', false, 'allUnlocked');
    bulk('#layers-hide-all', 'visible', false, 'allHidden');
    bulk('#layers-show-all', 'visible', true, 'allShown');
    const coverBtn = root.querySelector('#layer-cover');
    const containBtn = root.querySelector('#layer-contain');
    if (coverBtn) coverBtn.addEventListener('click', () => {
      const res = store.fitLayerToCanvas('cover');
      store.bus.emit('toast', res.ok ? 'fittedCover' : (res.reason || 'noLayer'), res.ok);
      rerender();
    });
    if (containBtn) containBtn.addEventListener('click', () => {
      const res = store.fitLayerToCanvas('contain');
      store.bus.emit('toast', res.ok ? 'fittedContain' : (res.reason || 'noLayer'), res.ok);
      rerender();
    });
    const trimBtn = root.querySelector('#layer-trim');
    if (trimBtn) trimBtn.addEventListener('click', () => {
      const res = store.trimLayerToContent();
      store.bus.emit('toast', res.ok ? (res.changed ? 'trimmed' : 'trimNothing') : (res.reason || 'noLayer'), res.ok);
      rerender();
    });
    const rasterBtn = root.querySelector('#layer-rasterize');
    if (rasterBtn) rasterBtn.addEventListener('click', () => {
      const res = store.rasterizeLayer();
      store.bus.emit('toast', res.ok ? 'rasterized' : (res.reason || 'noLayer'), res.ok);
      rerender();
    });
    const styleCopy = root.querySelector('#style-copy');
    const stylePaste = root.querySelector('#style-paste');
    if (styleCopy) styleCopy.addEventListener('click', () => {
      const res = store.copyLayerStyle();
      store.bus.emit('toast', res.ok ? 'styleCopied' : (res.reason || 'noLayer'), res.ok);
      rerender();
    });
    if (stylePaste) stylePaste.addEventListener('click', () => {
      const res = store.pasteLayerStyle();
      store.bus.emit('toast', res.ok ? 'stylePasted' : (res.reason || 'emptyClipboard'), res.ok);
      rerender();
    });
    const pasteBtn = root.querySelector('#layer-paste');
    const pastePage = root.querySelector('#layer-paste-page');
    if (pasteBtn) {
      pasteBtn.addEventListener('click', () => {
        const target = pastePage ? Number(pastePage.value) : null;
        const onOtherPage = target != null && Number.isInteger(target) && target !== (store.doc.activePage || 0);
        const res = onOtherPage ? store.pasteLayersIntoPage(target) : store.pasteLayers();
        store.bus.emit('toast', res.ok ? (onOtherPage ? 'layersPastedOnPage' : 'layersPasted') : (res.reason || 'emptyClipboard'), res.ok);
        rerender();
      });
    }
    root.querySelectorAll('[data-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.add;
        if (kind === 'image') { root.dispatchEvent(new CustomEvent('pick-image', { bubbles: true })); return; }
        store.addLayer(kind);
        rerender();
      });
    });
    // Keyboard on the layer list: arrows move the selection, Alt+arrows move the layer itself,
    // Delete removes it. Without this the panel was mouse-only, which also meant a keyboard user
    // could not reach reordering at all.
    // Touch path for a multi-selection: press and hold a layer row to add it to (or drop it from)
    // the picked set. A plain tap still selects that one layer, as before.
    // Double-click a row to rename that layer, the way every design tool does it. The properties
    // section only renders for the active layer, so the row is selected first.
    root.querySelectorAll('.layer-item').forEach((row) => {
      row.addEventListener('dblclick', () => {
        const id = row.dataset.id;
        if (store.doc.activeLayerId !== id) store.setActiveLayer(id);
        // Selecting the row re-renders the panel, so the input is looked up fresh after the paint
        // instead of holding a node that is about to be replaced.
        let tries = 0;
        const grab = () => {
          const input = document.getElementById('layer-rename');
          if (input) { input.focus(); input.select?.(); input.scrollIntoView({ block: 'center' }); return; }
          if (tries++ < 25) setTimeout(grab, 80);
        };
        grab();
      });
    });
    root.querySelectorAll('.layer-item').forEach((row) => {
      let holdTimer = 0;
      const start = () => {
        holdTimer = setTimeout(() => {
          holdTimer = 0;
          const id = row.dataset.id;
          const entering = !store.multiSelectMode;
          if (entering) store.setMultiSelectMode(true);
          // Entering the mode seeds the active layer; a long press on that same row must keep it
          // selected instead of toggling it straight back off.
          if (!store.isLayerSelected(id)) store.toggleLayerSelection(id);
          else if (!entering) store.toggleLayerSelection(id);
          store.bus.emit('toast', getLang() === 'ar'
            ? `تحديد متعدد: ${store.selectedLayerIds.length} طبقة`
            : `Multi-selection: ${store.selectedLayerIds.length} layers`, true);
          rerender();
        }, 550);
      };
      const cancel = () => { if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; } };
      // The drag handle and the buttons own their own gestures: a hold there would re-render the
      // list in the middle of a drag and the reorder would be lost.
      row.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, [data-drag]')) return;
        start();
      });
      row.addEventListener('pointerup', cancel);
      row.addEventListener('pointerleave', cancel);
      row.addEventListener('pointercancel', cancel);
    });

    const focusRow = (id) => {
      const el = root.querySelector(`.layer-item[data-id="${id}"]`);
      if (el) el.focus();
    };
    root.querySelectorAll('.layer-item').forEach((row) => {
      row.addEventListener('keydown', (e) => {
        if (e.target.closest('input, textarea, select')) return;
        if (!['ArrowUp', 'ArrowDown', 'Delete', 'Backspace'].includes(e.key)) return;
        // The app has a global Delete shortcut for the active layer; without this the row handler
        // and the shortcut both fire and two layers disappear.
        e.stopPropagation();
        const ids = [...root.querySelectorAll('.layer-list .layer-item')].map((el) => el.dataset.id);
        const at = ids.indexOf(row.dataset.id);
        if (at < 0) return;
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const step = e.key === 'ArrowDown' ? 1 : -1;
          if (e.altKey || e.metaKey) {
            const to = at + step;
            if (to < 0 || to >= ids.length) return;
            const next = ids.slice();
            next[at] = ids[to];
            next[to] = ids[at];
            store.setLayerOrder(next);
            rerender();
            focusRow(row.dataset.id);
          } else {
            const to = Math.min(ids.length - 1, Math.max(0, at + step));
            if (to === at) return;
            store.setActiveLayer(ids[to]);
            rerender();
            focusRow(ids[to]);
          }
          return;
        }
        e.preventDefault();
        const gone = row.dataset.id;
        const idx = ids.indexOf(gone);
        store.deleteLayer(gone);
        rerender();
        const left = [...root.querySelectorAll('.layer-list .layer-item')].map((el) => el.dataset.id);
        focusRow(left[Math.min(idx, left.length - 1)]);
      });
    });

    root.querySelectorAll('.layer-item').forEach((row) => {
      const id = row.dataset.id;
      row.addEventListener('click', (e) => {
        if (e.target.closest('[data-act]')) return;
        if (store.multiSelectMode) store.toggleLayerSelection(id);
        else store.setActiveLayer(id);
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
          if (act === 'copy') {
            const ids = store.selectedLayerIds?.includes(id) ? store.selectedLayerIds : [id];
            const res = store.copyLayersToClipboard(ids);
            store.bus.emit('toast', res.ok ? 'layersCopied' : (res.reason || 'noLayer'), res.ok);
            rerender();
            return;
          }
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
          // The panel can hold more than one list (the side panel and the sheet), so the drag works
          // on the list the row actually lives in.
          const list = dragRow.closest('.layer-list');
          if (!list) return;
          const rows = [...list.querySelectorAll('.layer-item')];
          // Which row is under the finger, worked out from the rows' own boxes. elementFromPoint
          // was unreliable here: anything drawn on top of the list (the filter chips row in this
          // panel) answered instead, so the drag silently did nothing.
          const target = rows.find((r) => {
            if (r === dragRow) return false;
            const b = r.getBoundingClientRect();
            return ev.clientY >= b.top && ev.clientY <= b.bottom;
          });
          if (!target) return;
          const from = rows.indexOf(dragRow), to = rows.indexOf(target);
          if (from < 0 || to < 0) return;
          if (from < to) target.after(dragRow); else target.before(dragRow);
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', cancel);
          row.classList.remove('dragging');
          const list = row.closest('.layer-list');
          const newIds = [];
          for (const el of [...list.children]) {
            if (el.classList.contains('layer-item')) { newIds.push(el.dataset.id); continue; }
            if (el.classList.contains('layer-group')) {
              const g = findGroup(el.dataset.gid);
              if (g && g.collapsed) {
                doc.layers.filter((l) => l.group === g.id).slice().reverse().forEach((l) => newIds.push(l.id));
              }
            }
          }
          // setLayerOrder takes the list top-first and reverses it into document order itself.
          // Reversing here too inverted the whole stack on every drag (e2e197 caught it).
          dragRow = null;
          store.setLayerOrder(newIds);
          rerender();
        };
        // A finger that turns into a scroll fires pointercancel; without this the row stayed
        // stuck in the dragging state and the next drag started from a stale row.
        const cancel = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', cancel);
          row.classList.remove('dragging');
          dragRow = null;
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', cancel);
      });
    });

    root.querySelectorAll('.layer-group').forEach((header) => {
      const gid = header.dataset.gid;
      const group = findGroup(gid);
      if (!group) return;
      header.querySelectorAll('[data-gact]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const act = btn.dataset.gact;
          if (act === 'visible') store.setGroupVisible(gid, !group.visible);
          if (act === 'collapse') store.setGroupCollapsed(gid, !group.collapsed);
          if (act === 'del') store.deleteGroup(gid);
          // One tap steps the group's opacity down: 100 → 75 → 50 → 25 → 100, with the number shown in
          // the group's own line, so the control says what it did instead of opening a panel for one value.
          if (act === 'fade') {
            const now = Math.round((group.opacity == null ? 1 : group.opacity) * 100);
            const next = now <= 25 ? 100 : now <= 50 ? 25 : now <= 75 ? 50 : 75;
            store.setGroupOpacity(gid, next / 100);
          }
          rerender();
        });
      });
    });


    root.querySelector(`#${pid}clear-filter`)?.addEventListener('click', () => {
      // An empty list under a filter must offer the way out, not just say "nothing matches".
      store.layersFilter = { query: '', kind: 'all' };
      store.bus.emit('layers:filter');
      if (typeof rerender === 'function') rerender();
    });
    const search = root.querySelector(`#${pid}layer-search`);
    if (search) {
      search.addEventListener('input', () => {
        store.setLayersFilter({ query: search.value });
        rerender();
        const again = document.querySelector(`#${pid}layer-search`);
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      });
    }
    root.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => { store.setLayersFilter({ kind: btn.dataset.filter }); rerender(); });
    });

    const multiBtn = root.querySelector('#layer-multi');
    if (multiBtn) {
      multiBtn.addEventListener('click', () => { store.setMultiSelectMode(!store.multiSelectMode); rerender(); });
    }
    root.querySelectorAll('[data-align]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = store.alignSelected(btn.dataset.align);
        store.bus.emit('toast', res.ok ? 'layersAligned' : (res.reason || 'noLayer'));
        rerender();
      });
    });
    root.querySelectorAll('[data-clip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = btn.dataset.clip === 'clear' ? store.setLayerClip(null) : store.clipToLayerBelow();
        const msg = res.ok
          ? (btn.dataset.clip === 'clear' ? 'اتشال القص' : 'الطبقة بقت مقصوصة على اللي تحتها')
          : (res.reason === 'noLayerBelow' ? 'مفيش طبقة تحت دي' : res.reason === 'noLayer' ? 'اختار طبقة الأول' : (res.reason || 'noLayer'));
        store.bus.emit('toast', msg, res.ok);
        rerender();
      });
    });
    root.querySelectorAll('[data-bool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = store.booleanPaths(btn.dataset.bool);
        const msg = res.ok ? `اتحاد/طرح: ${res.contours} مسار` : (res.reason === 'needTwoLayers' ? 'اختار طبقتين أو أكتر' : res.reason === 'emptyResult' ? 'النتيجة فاضية — الشكلين بيتلامسوا من غير ما يتقاطعوا، حرّك واحد شوية' : (res.reason || 'noLayer'));
        store.bus.emit('toast', msg, res.ok);
        rerender();
      });
    });
    root.querySelectorAll('[data-space]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = store.spaceEvenlySelected(btn.dataset.space);
        store.bus.emit('toast', res.ok
          ? (getLang() === 'ar' ? `مسافات متساوية: ${res.gap}px بين ${res.count} طبقات` : `Equal gaps: ${res.gap}px between ${res.count} layers`)
          : (res.reason === 'needThreeLayers' ? (getLang() === 'ar' ? 'محتاج ٣ طبقات على الأقل' : 'Needs at least 3 layers') : (res.reason || 'noLayer')), res.ok);
        rerender();
      });
    });
    root.querySelectorAll('[data-dist]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = store.distributeSelected(btn.dataset.dist);
        store.bus.emit('toast', res.ok ? 'layersDistributed' : (res.reason || 'needThreeLayers'));
        rerender();
      });
    });
    const selAll = root.querySelector(`#${pid}sel-all-layers`);
    if (selAll) selAll.addEventListener('click', () => { store.selectAllLayers(); rerender(); });
    const selClear = root.querySelector(`#${pid}sel-clear-layers`);
    if (selClear) selClear.addEventListener('click', () => { store.clearLayerSelection(); rerender(); });

    root.querySelector('#layer-mask-sel')?.addEventListener('click', () => {
      const res = store.maskFromSelection();
      const message = res.ok
        ? L(`اتعمل ماسك على «${res.name}» — اللي برّه التحديد اتخفي، وتراجع واحد بيرجّعه.`, `A mask was added to "${res.name}" — everything outside the selection is hidden, one undo brings it back.`)
        : res.reason === 'noSelection'
          ? L('مفيش تحديد على الكانفس — اعمل تحديد الأول وبعدين اضغط هنا.', 'No selection on the canvas — make one first, then press this.')
          : L('مفيش طبقة نشطة.', 'No active layer.');
      store.bus?.emit?.('toast', message);   // the toast survives the panel rebuild
      rerender();
      // The panel is rebuilt by rerender(), so the message goes into the fresh element — writing it before
      // the rebuild left an empty line and a user who could not tell whether anything happened.
      // The rebuild is asynchronous (the sheet is re-opened), so the message is written once it lands.
      setTimeout(() => {
        const fresh = document.querySelector('#layer-mask-note');
        if (fresh) fresh.textContent = message;
      }, 120);
    });
    const newGroupBtn = root.querySelector('#layer-group-new');
    if (newGroupBtn) {
      newGroupBtn.addEventListener('click', () => {
        const group = store.addGroup();
        store.bus.emit('toast', group ? 'groupCreated' : 'noLayer');
        rerender();
      });
    }
    const groupSelect = root.querySelector('#layer-group');
    if (groupSelect && active) {
      groupSelect.addEventListener('change', () => {
        store.moveLayerToGroup(active.id, groupSelect.value || null);
        rerender();
      });
    }
    const groupRename = root.querySelector('#group-rename');
    if (groupRename && active && active.group) {
      groupRename.addEventListener('input', () => {
        store.renameGroup(active.group, groupRename.value);
        const head = root.querySelector(`.layer-group[data-gid="${active.group}"] .layer-name`);
        if (head) head.textContent = groupRename.value;
      });
    }

    if (active) {
      root.querySelectorAll('[data-fx-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const kind = btn.dataset.fxToggle;
          const current = active.effects?.[kind]?.on === true;
          store.setLayerEffect(active.id, kind, { on: !current });
          rerender();
        });
      });
      const bindColor = (id, kind) => {
        const el = root.querySelector(id);
        if (!el) return;
        el.addEventListener('input', () => store.setLayerEffect(active.id, kind, { color: el.value }));
      };
      bindColor('#fx-shadow-color', 'shadow');
      bindColor('#fx-stroke-color', 'stroke');
      bindColor('#fx-glow-color', 'glow');
      bindColor('#fx-overlay-color', 'overlay');
      const gradFrom = root.querySelector('#fx-grad-from');
      if (gradFrom) gradFrom.addEventListener('input', () => store.setLayerEffect(active.id, 'gradientOverlay', { from: gradFrom.value }));
      const gradTo = root.querySelector('#fx-grad-to');
      if (gradTo) gradTo.addEventListener('input', () => store.setLayerEffect(active.id, 'gradientOverlay', { to: gradTo.value }));
      bindSlider(root, 'fx-inner-blur', (v) => store.setLayerEffect(active.id, 'innerShadow', { blur: v }));
      bindSlider(root, 'fx-inner-opacity', (v) => store.setLayerEffect(active.id, 'innerShadow', { opacity: v / 100 }));
      bindSlider(root, 'fx-bevel-depth', (v) => store.setLayerEffect(active.id, 'bevel', { depth: v }));
      bindSlider(root, 'fx-bevel-strength', (v) => store.setLayerEffect(active.id, 'bevel', { strength: v / 100 }));
      bindSlider(root, 'fx-pattern-scale', (v) => store.setLayerEffect(active.id, 'patternOverlay', { scale: v }));
      bindSlider(root, 'fx-pattern-opacity', (v) => store.setLayerEffect(active.id, 'patternOverlay', { opacity: v / 100 }));
      const pat = root.querySelector('#fx-pattern-kind');
      if (pat) pat.addEventListener('change', () => store.setLayerEffect(active.id, 'patternOverlay', { pattern: pat.value }));
      bindColor('#fx-pattern-color', 'patternOverlay');
      bindSlider(root, 'fx-satin-distance', (v) => store.setLayerEffect(active.id, 'satin', { distance: v }));
      bindSlider(root, 'fx-satin-opacity', (v) => store.setLayerEffect(active.id, 'satin', { opacity: v / 100 }));
      bindSlider(root, 'fx-shadow-blur', (v) => store.setLayerEffect(active.id, 'shadow', { blur: v }));
      bindSlider(root, 'fx-shadow-dy', (v) => store.setLayerEffect(active.id, 'shadow', { dy: v }));
      bindSlider(root, 'fx-shadow-opacity', (v) => store.setLayerEffect(active.id, 'shadow', { opacity: v / 100 }));
      bindSlider(root, 'fx-stroke-width', (v) => store.setLayerEffect(active.id, 'stroke', { width: v }));
      bindSlider(root, 'fx-glow-blur', (v) => store.setLayerEffect(active.id, 'glow', { blur: v }));
      bindSlider(root, 'fx-glow-opacity', (v) => store.setLayerEffect(active.id, 'glow', { opacity: v / 100 }));
      root.querySelectorAll('[data-fx-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const preset = findPreset(btn.dataset.fxPreset);
          const patch = presetPatch(preset);
          if (!patch) return;
          // Multi-select works here too: the preset lands on every selected layer in one undo step.
          const ids = store.selectionIds();
          const res = store.applyEffectsTo(ids, patch.effects);
          fxPresetNote = res.ok
            ? `اتطبّق «${preset.name}» على ${res.count} ${res.count === 1 ? 'طبقة' : 'طبقات'}`
            : 'مفيش طبقة محددة';
          rerender();
        });
      });
      root.querySelectorAll('[data-fx-preset-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          removePreset(btn.dataset.fxPresetDel);
          rerender();
        });
      });
      root.querySelector('#fx-preset-save')?.addEventListener('click', () => {
        const res = savePreset(root.querySelector('#fx-preset-name')?.value, active);
        fxPresetNote = res.ok ? `اتحفظ «${res.name}»` : res.reason === 'noName' ? 'اكتب اسم للستايل' : 'الطبقة مفيهاش تأثيرات';
        if (res.ok) rerender();
        else {
          const note = root.querySelector('#fx-preset-note');
          if (note) note.textContent = fxPresetNote;
        }
      });
      const resetFx = root.querySelector('#fx-reset');
      if (resetFx) resetFx.addEventListener('click', () => { store.resetLayerEffects(active.id); rerender(); });
    }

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
