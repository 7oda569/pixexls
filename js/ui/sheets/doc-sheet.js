// Document panel: size info, background, import, export, save, new document.
import { t, getLang } from '../../core/i18n.js';
import { esc } from '../ui-kit.js';
import { ZONE_PRESETS, readZone, saveZone, zoneShare } from '../../engines/safe-zones.js';

export function docSheet(store, handlers) {
  const doc = store.doc;
  const zone = readZone();
  const html = `
    <div class="group">
      <h3>${t('docInfo')}</h3>
      <div class="row"><span class="lbl">${t('fileName')}</span><span class="grow"></span><span class="mono">${esc(doc.name)}</span></div>
      <div class="row"><span class="lbl">${t('width')} × ${t('height')}</span><span class="grow"></span><span class="mono">${doc.width} × ${doc.height}</span></div>
      <div class="row"><span class="lbl">${t('layersCount')}</span><span class="grow"></span><span class="mono">${doc.layers.length}</span></div>
      <div class="row"><span class="lbl">${t('historySteps')}</span><span class="grow"></span><span class="mono">${store.history.depth}</span></div>
      <div class="row"><span class="lbl">${t('background')}</span><span class="grow"></span>
        <input type="color" id="doc-bg" value="${esc(doc.backgroundColor)}">
        <button class="chip ${doc.background === 'transparent' ? 'on' : ''}" id="doc-bg-toggle">${doc.background === 'transparent' ? t('transparent') : t('solidColor')}</button>
      </div>
    </div>
    <div class="group">
      <h3>${t('importImage')} / ${t('exportPng')}</h3>
      <div class="row wrap">
        <button class="btn" id="doc-import">${t('importImage')}</button>
        <button class="btn" id="doc-export-png">${t('exportPng')}</button>
        <button class="btn" id="doc-export-jpg">${t('exportJpg')}</button>
      </div>
      <div class="row wrap">
        <button class="btn" id="doc-export-psd">${t('exportPsd')}</button>
        <button class="btn" id="doc-export-svg">${t('exportSvg')}</button>
        <button class="btn" id="doc-export-pdf">${t('exportPdf')}</button>
      </div>
      <p class="small-note">${t('exportHint')}</p>
      <div class="row wrap">
        <button class="btn" id="doc-save-file">${t('saveProjectFile')}</button>
        <button class="btn" id="doc-open-file">${t('openProjectFile')}</button>
      </div>
      <p class="small-note">${t('projectFileHint')}</p>
      <div class="row"><span class="lbl">${t('exportJpegQuality')}</span><span class="grow"></span>
        <input type="number" class="num" id="doc-jpg-q" value="92" min="30" max="100">
      </div>
    </div>
    <div class="group" id="doc-safezone-group">
      <h3>مناطق أمان المنصات</h3>
      <p class="small-note">أشرطة شفافة بتوريك الجزء اللي واجهة المنصة بتغطيه (هيدر الستوري، شريط الرد، الكابشن). الأرقام <b>تقديرية</b> وقابلة للتعديل، و<b>مابتطلعش في التصدير</b> — مرسومة على طبقة العرض بس.</p>
      <div class="row wrap" style="gap:6px">
        <div class="field grow" style="min-width:170px"><span class="lbl">المنصة</span>
          <select id="zone-preset">
            ${ZONE_PRESETS.map((z) => `<option value="${z.id}" ${(zone && zone.id === z.id) || (!zone && z.id === 'none') ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="row wrap" style="gap:6px">
        <div class="field" style="min-width:80px"><span class="lbl">فوق (px)</span>
          <input type="number" class="num" id="zone-top" value="${zone ? zone.top : 0}" min="0" max="2000"></div>
        <div class="field" style="min-width:80px"><span class="lbl">تحت (px)</span>
          <input type="number" class="num" id="zone-bottom" value="${zone ? zone.bottom : 0}" min="0" max="2000"></div>
        <div class="field" style="min-width:80px"><span class="lbl">الحافة (px)</span>
          <input type="number" class="num" id="zone-side" value="${zone ? zone.side : 0}" min="0" max="1000"></div>
      </div>
      <div class="row wrap">
        <button class="btn primary" id="zone-apply">طبّق المناطق</button>
        <button class="btn" id="zone-clear">شيلها</button>
      </div>
      <p class="small-note" id="zone-note">${zone ? `المناطق بتغطي ${Math.round(zoneShare(zone, doc) * 100)}٪ من اللوحة` : 'مفيش مناطق ظاهرة'}</p>
    </div>
    <div class="group" id="doc-guides-group">
      <h3>أدلة حرة (Guides)</h3>
      <p class="small-note">دليل = خط بتحدده بنفسك، بيفضل مرسوم على اللوحة والطبقات بتلزق فيه وقت السحب (زي حواف اللوحة والطبقات). بأداة التحريك: اسحب الدليل نفسه لتغيير مكانه، واسحبه برّه اللوحة عشان تحذفه.</p>
      <div class="row wrap">
        <div class="field" style="min-width:90px"><span class="lbl">رأسي (x)</span>
          <input type="number" class="num" id="doc-guide-x" value="${Math.round(doc.width / 2)}" min="0" max="${doc.width}"></div>
        <button class="chip" id="doc-guide-add-x">أضف دليل رأسي</button>
        <div class="field" style="min-width:90px"><span class="lbl">أفقي (y)</span>
          <input type="number" class="num" id="doc-guide-y" value="${Math.round(doc.height / 2)}" min="0" max="${doc.height}"></div>
        <button class="chip" id="doc-guide-add-y">أضف دليل أفقي</button>
      </div>
      <div class="row wrap" id="doc-guide-list" style="gap:4px">
        ${(doc.guides || []).length
          ? doc.guides.map((g) => `<button class="chip" data-guide-del="${g.id}" title="${getLang() === 'ar' ? 'اضغط للحذف' : 'Click to delete'}">${g.axis === 'x' ? (getLang() === 'ar' ? 'رأسي' : 'Vertical') : (getLang() === 'ar' ? 'أفقي' : 'Horizontal')} ${g.pos} ✕</button>`).join('')
          : '<span class="small-note">مفيش أدلة لسه.</span>'}
      </div>
      <div class="row wrap">
        <button class="btn" id="doc-guide-clear">امسح كل الأدلة</button>
        <button class="chip ${store.rulers !== false ? 'on' : ''}" id="doc-rulers">مساطر</button>
      </div>
    </div>
    <div class="group">
      <h3>${t('canvasTransform')}</h3>
      <div class="row wrap">
        <div class="field" style="min-width:100px"><span class="lbl">${t('width')}</span>
          <input type="number" class="num" id="doc-w" value="${doc.width}" min="16" max="5000"></div>
        <div class="field" style="min-width:100px"><span class="lbl">${t('height')}</span>
          <input type="number" class="num" id="doc-h" value="${doc.height}" min="16" max="5000"></div>
        <button class="chip ${store.resizeScaleContent ? 'on' : ''}" id="doc-scale-toggle">${t('scaleContent')}: ${store.resizeScaleContent ? t('onState') : t('offState')}</button>
        <button class="btn" id="doc-resize">${t('applyResize')}</button>
      </div>
      <p class="small-note" id="doc-scale-note">${store.resizeScaleContent
        ? t('scaleContentOnHint')
        : t('scaleContentOffHint')}</p>
      <div class="row wrap">
        <button class="chip" id="doc-rot-cw">${t('rotateCw')}</button>
        <button class="chip" id="doc-rot-ccw">${t('rotateCcw')}</button>
        <button class="chip" id="doc-flip-h">${t('flipH')}</button>
        <button class="chip" id="doc-flip-v">${t('flipV')}</button>
        <button class="chip" id="doc-crop-sel" title="${t('cropToSelectionHint')}">${t('cropToSelection')}</button>
      </div>
      <div class="row wrap">
        <div class="field" style="min-width:90px"><span class="lbl">${t('marginPx')}</span>
          <input type="number" class="num" id="doc-margin" value="40" min="1" max="2000"></div>
        <button class="chip" id="doc-expand" title="${t('expandHint')}">${t('expandCanvas')}</button>
        <button class="chip" id="doc-crop-art" title="${t('cropToArtworkHint')}">${t('cropToArtwork')}</button>
      </div>
      <p class="small-note">${t('canvasTransformHint')}</p>
    </div>
    <div class="group">
      <h3>${t('projects')}</h3>
      <div class="row wrap">
        <button class="btn primary" id="doc-save">${t('save')}</button>
        <button class="btn" id="doc-new">${t('newDoc')}</button>
        <button class="btn" id="doc-duplicate">${t('duplicateLayer')}</button>
      </div>
    </div>`;

  function bind(root) {
    const bg = root.querySelector('#doc-bg');
    bg.addEventListener('input', () => {
      store.doc.backgroundColor = bg.value;
      store.doc.background = 'color';
      store.commit('doc-bg', { coalesce: true });
      root.querySelector('#doc-bg-toggle').textContent = t('solidColor');
    });
    root.querySelector('#doc-bg-toggle').addEventListener('click', () => {
      store.doc.background = store.doc.background === 'color' ? 'transparent' : 'color';
      store.commit('doc-bg', { coalesce: false });
      root.querySelector('#doc-bg-toggle').textContent = store.doc.background === 'transparent' ? t('transparent') : t('solidColor');
    });
    root.querySelector('#doc-import').addEventListener('click', () => handlers.importImage());
    root.querySelector('#doc-export-png').addEventListener('click', () => handlers.exportAs('png'));
    root.querySelector('#doc-export-jpg').addEventListener('click', () => {
      const q = Math.max(30, Math.min(100, Number(root.querySelector('#doc-jpg-q').value) || 92)) / 100;
      handlers.exportAs('jpg', q);
    });
    root.querySelector('#doc-export-psd').addEventListener('click', () => handlers.exportAs('psd'));
    root.querySelector('#doc-export-svg').addEventListener('click', () => handlers.exportAs('svg'));
    root.querySelector('#doc-export-pdf').addEventListener('click', () => handlers.exportAs('pdf'));
    root.querySelector('#zone-preset')?.addEventListener('change', (e) => {
      const preset = ZONE_PRESETS.find((z) => z.id === e.target.value);
      if (!preset) return;
      // Picking a platform fills the numbers; "طبّق" is still what turns the bands on.
      root.querySelector('#zone-top').value = preset.top;
      root.querySelector('#zone-bottom').value = preset.bottom;
      root.querySelector('#zone-side').value = preset.side;
    });
    root.querySelector('#zone-apply')?.addEventListener('click', () => {
      const presetId = root.querySelector('#zone-preset')?.value || 'none';
      const preset = ZONE_PRESETS.find((z) => z.id === presetId);
      const zoneInput = {
        id: presetId,
        name: preset ? preset.name : 'مناطق أمان',
        top: Number(root.querySelector('#zone-top')?.value),
        bottom: Number(root.querySelector('#zone-bottom')?.value),
        side: Number(root.querySelector('#zone-side')?.value)
      };
      const saved = saveZone(zoneInput);
      store.setSafeZone(saved);
      handlers.toast?.(saved ? 'المناطق ظاهرة' : 'مفيش مناطق', !!saved);
      handlers.refresh?.();
    });
    root.querySelector('#zone-clear')?.addEventListener('click', () => {
      saveZone(null);
      store.setSafeZone(null);
      handlers.toast?.('المناطق اتشالت', true);
      handlers.refresh?.();
    });

    root.querySelector('#doc-guide-add-x')?.addEventListener('click', () => {
      const v = Number(root.querySelector('#doc-guide-x')?.value);
      const g = store.addGuide('x', v);
      handlers.toast?.(g ? `دليل رأسي عند ${g.pos}` : 'مقدرتش أضيف الدليل', !!g);
      handlers.refresh?.();
    });
    root.querySelector('#doc-guide-add-y')?.addEventListener('click', () => {
      const v = Number(root.querySelector('#doc-guide-y')?.value);
      const g = store.addGuide('y', v);
      handlers.toast?.(g ? `دليل أفقي عند ${g.pos}` : 'مقدرتش أضيف الدليل', !!g);
      handlers.refresh?.();
    });
    root.querySelectorAll('[data-guide-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.removeGuide(btn.dataset.guideDel);
        handlers.refresh?.();
      });
    });
    root.querySelector('#doc-rulers')?.addEventListener('click', () => {
      const on = store.setRulers(store.rulers === false);
      handlers.toast?.(on ? 'المساطر ظاهرة' : 'المساطر اتخفت', on);
      handlers.refresh?.();
    });
    root.querySelector('#doc-guide-clear')?.addEventListener('click', () => {
      const had = store.clearGuides();
      handlers.toast?.(had ? 'اتمسحت كل الأدلة' : 'مفيش أدلة', had);
      handlers.refresh?.();
    });

    const applyResize = () => {
      const w = Number(root.querySelector('#doc-w').value);
      const h = Number(root.querySelector('#doc-h').value);
      const res = store.resizeCanvas(w, h, { scaleContent: store.resizeScaleContent });
      store.bus.emit('toast', res.ok ? 'canvasResized' : (res.reason || 'noDoc'));
      handlers.refresh();
    };
    root.querySelector('#doc-scale-toggle').addEventListener('click', (e) => {
      store.resizeScaleContent = !store.resizeScaleContent;
      const on = store.resizeScaleContent;
      e.currentTarget.classList.toggle('on', on);
      // The button says which state it is in, and the note says what that means: a toggle whose text
      // never changes leaves the user guessing whether scaling is on (review, 29 Dec).
      e.currentTarget.textContent = `${t('scaleContent')}: ${on ? t('onState') : t('offState')}`;
      const note = root.querySelector('#doc-scale-note');
      if (note) note.textContent = on ? t('scaleContentOnHint') : t('scaleContentOffHint');
    });
    root.querySelector('#doc-resize').addEventListener('click', applyResize);
    root.querySelector('#doc-rot-cw').addEventListener('click', () => {
      const res = store.rotateCanvas('cw');
      store.bus.emit('toast', res.ok ? 'canvasRotated' : (res.reason || 'noDoc'));
      if (res.droppedMasks) store.bus.emit('toast', 'masksDropped');
      handlers.refresh();
    });
    root.querySelector('#doc-rot-ccw').addEventListener('click', () => {
      const res = store.rotateCanvas('ccw');
      store.bus.emit('toast', res.ok ? 'canvasRotated' : (res.reason || 'noDoc'));
      if (res.droppedMasks) store.bus.emit('toast', 'masksDropped');
      handlers.refresh();
    });
    root.querySelector('#doc-flip-h').addEventListener('click', () => { store.flipCanvas('h'); handlers.refresh(); });
    root.querySelector('#doc-flip-v').addEventListener('click', () => { store.flipCanvas('v'); handlers.refresh(); });
    root.querySelector('#doc-crop-sel').addEventListener('click', () => {
      const b = store.selection && store.selection.active ? store.selection.bounds : null;
      if (!b) { store.bus.emit('toast', 'cropNeedsSelection'); return; }
      const res = store.cropCanvasTo({ x: b.x, y: b.y, w: b.w, h: b.h });
      store.bus.emit('toast', res.ok ? 'croppedToSelection' : (res.reason || 'cropNeedsSelection'), res.ok);
      if (res.ok) handlers.refresh && handlers.refresh();
    });
    root.querySelector('#doc-expand').addEventListener('click', () => {
      const m = Math.max(1, Math.min(2000, Math.round(Number(root.querySelector('#doc-margin').value) || 40)));
      const res = store.expandCanvas(m);
      store.bus.emit('toast', res.ok ? 'canvasExpanded' : (res.reason || 'noMargin'), res.ok);
      if (res.ok) handlers.refresh && handlers.refresh();
    });
    root.querySelector('#doc-crop-art').addEventListener('click', () => {
      const pad = Math.max(0, Math.min(2000, Math.round(Number(root.querySelector('#doc-margin').value) || 0)));
      const res = store.cropCanvasToArtwork({ padding: pad });
      store.bus.emit('toast', res.ok ? 'croppedToArtwork' : (res.reason || 'noArtwork'), res.ok);
      if (res.ok) handlers.refresh && handlers.refresh();
    });
    root.querySelector('#doc-save-file').addEventListener('click', () => {
      const res = store.saveProjectFile();
      store.bus.emit('toast', res.ok ? 'projectFileSaved' : (res.reason || 'noDoc'));
    });
    root.querySelector('#doc-open-file').addEventListener('click', () => handlers.openProjectFile());
    root.querySelector('#doc-save').addEventListener('click', () => handlers.saveNow());
    root.querySelector('#doc-new').addEventListener('click', () => handlers.newDocument());
    root.querySelector('#doc-duplicate').addEventListener('click', () => handlers.duplicateDocument());
  }
  return { title: t('document'), html, bind };
}
