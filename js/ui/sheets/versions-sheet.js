// Version history — named snapshots of the whole project you can come back to.
import { t } from '../../core/i18n.js';
import { esc } from '../ui-kit.js';

// Human wording for the internal commit labels.
const STEP_LABELS = {
  'add-layer': 'إضافة طبقة', 'layer-props': 'خصائص طبقة', 'layer-visible': 'إظهار/إخفاء طبقة',
  'layer-lock': 'قفل/فتح طبقة', 'stroke': 'رسم بالفرشاة', 'paint': 'رسم', 'eraser': 'مسح', 'shape-fill': 'لون شكل',
  'shape-gradient': 'تدرج', 'raster-gradient': 'تلوين بتدرج', 'doc-background-gradient': 'تدرج الخلفية',
  'path-node': 'عقدة مسار', 'path-node-move': 'تحريك عقدة', 'path-node-pick': 'اختيار عقدة',
  'path-close': 'إغلاق مسار', 'path-delete-node': 'حذف عقدة', 'cut-selection': 'قص',
  'paste': 'لصق', 'selection-to-layer': 'تحديد ← طبقة', 'selection-to-path': 'تحديد ← مسار',
  'fill-selection': 'تعبئة', 'filters': 'فلاتر', 'filters-reset': 'تصفير فلاتر',
  'doc-name': 'اسم المستند', 'crop': 'قص اللوحة', 'transform-doc': 'تحويل اللوحة'
};
function stepLabel(label) {
  return STEP_LABELS[label] || label;
}

export function versionsSheet(store) {
  const html = `
    <div class="row wrap">
      <input type="text" id="ver-label" class="grow" placeholder="${t('versionLabel')}" maxlength="60">
      <button class="btn primary" id="ver-save">${t('saveVersion')}</button>
    </div>
    <div class="group">
      <h3>${t('stepLog')}</h3>
      <div id="step-log"><p class="small-note">…</p></div>
    </div>
    <div id="ver-list"><p class="small-note">…</p></div>`;
  async function bind(root) {
    const listEl = root.querySelector('#ver-list');
    const logEl = root.querySelector('#step-log');
    const steps = (store.stepLog || []).slice(-40).reverse();
    logEl.innerHTML = steps.length
      ? `<ul class="list-plain">${steps.map((s) => `
          <li>
            <span class="mono" style="color:var(--muted)">${new Date(s.at).toLocaleTimeString()}</span>
            <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(stepLabel(s.label))}${s.count > 1 ? ` ×${s.count}` : ''}</span>
          </li>`).join('')}</ul>`
      : `<p class="small-note">${t('noSteps')}</p>`;
    const render = async () => {
      let items = [];
      try { items = await store.listVersions(); } catch (err) { console.error(err); }
      if (!items.length) { listEl.innerHTML = `<p class="small-note">${t('noVersions')}</p>`; return; }
      listEl.innerHTML = `<ul class="list-plain">${items.map((v) => `
        <li data-id="${v.id}">
          <span style="min-width:0">
            <span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(v.label || t('untitledVersion'))}</span>
            <span class="mono" style="color:var(--muted)">${new Date(v.createdAt).toLocaleString()} · ${v.width}×${v.height} · ${v.layers} ${t('layersCount')}</span>
          </span>
          <span style="display:flex;gap:4px">
            <button class="chip" data-restore="${v.id}">${t('restore')}</button>
            <button class="chip" data-del="${v.id}">${t('delete')}</button>
          </span>
        </li>`).join('')}</ul>`;
      listEl.querySelectorAll('[data-restore]').forEach((b) => b.addEventListener('click', async () => {
        const ok = await store.restoreVersion(b.dataset.restore);
        store.bus.emit('toast', ok ? 'versionRestored' : 'loadFailed');
        if (ok) { store.bus.emit('doc:loaded', store.doc); render(); }
      }));
      listEl.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        await store.deleteVersion(b.dataset.del);
        render();
      }));
    };
    root.querySelector('#ver-save').addEventListener('click', async () => {
      const label = root.querySelector('#ver-label').value;
      const rec = await store.createVersion(label);
      store.bus.emit('toast', rec ? 'versionSaved' : 'saveFailed');
      root.querySelector('#ver-label').value = '';
      render();
    });
    await render();
  }
  return { title: t('versionHistory'), html, bind };
}
