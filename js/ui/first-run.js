// First run (req. 341): one short card on the very first visit, with three buttons that do the
// thing they name. It never blocks the canvas: skip is always there, and it shows once.
import { getLang } from '../core/i18n.js';

const FLAG = 'pixexls.onboarded';
const L = (ar, en) => (getLang() === 'ar' ? ar : en);

export function needsFirstRun() {
  try { return !localStorage.getItem(FLAG); } catch { return false; }
}

export function markOnboarded() {
  try { localStorage.setItem(FLAG, String(Date.now())); } catch { /* private mode: it shows again, no harm */ }
}

// Opening any panel is the person moving on, so the takeover comes down and does not come back. This was
// already being called by openSheet — but it was never exported, so the import threw and the catch
// swallowed it, and the card stayed on top of every panel.
export function dismissFirstRun() {
  if (typeof document === 'undefined') return false;
  const card = document.getElementById('first-run');
  if (!card) return false;
  markOnboarded();
  card.remove();
  return true;
}

export function showFirstRun({ store, ui, onPickTemplate = null, onPreview = null } = {}) {
  if (typeof document === 'undefined' || document.getElementById('first-run')) return null;
  const card = document.createElement('div');
  card.id = 'first-run';
  const sizes = [
    { label: L('بوست مربع', 'Square post'), w: 1080, h: 1080 },
    { label: L('ستوري', 'Story'), w: 1080, h: 1920 },
    { label: L('منشور عريض', 'Wide post'), w: 1200, h: 630 }
  ];
  card.innerHTML = [
    '<div class="fr-card">',
    `<h2>${L('أهلاً — ٣ خطوات وتبقى شغّال', 'Welcome — three steps and you are working')}</h2>`,
    '<ol class="fr-steps">',
    `<li><strong>${L('١) اختار مقاس', '1) Pick a size')}</strong>`,
    `<div class="fr-row">${sizes.map((s, i) => `<button class="chip" data-size="${i}">${s.label} · <span dir="ltr">${s.w}×${s.h}</span></button>`).join('')}</div></li>`,
    `<li><strong>${L('٢) ابدأ من قالب أو من الصفر', '2) Start from a template or empty')}</strong>`,
    `<div class="fr-row"><button class="chip" id="fr-template">${L('افتح القوالب', 'Open templates')}</button><button class="chip" id="fr-empty">${L('فاضي — ابدأ ارسم', 'Empty — start drawing')}</button></div></li>`,
    `<li><strong>${L('٣) شوف شغلك قبل التصدير', '3) See it before you export')}</strong>`,
    `<div class="fr-row"><button class="chip" id="fr-preview">${L('معاينة كبيرة', 'Big preview')}</button><button class="chip" id="fr-export">${L('لوحة التصدير', 'Export panel')}</button></div></li>`,
    '</ol>',
    `<div class="fr-row fr-foot"><button class="btn" id="fr-skip">${L('متظهرش تاني', 'Do not show again')}</button></div>`,
    '</div>'
  ].join('');
  document.body.appendChild(card);

  const close = () => { markOnboarded(); card.remove(); };
  card.querySelector('#fr-skip').addEventListener('click', close);
  card.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => {
    const s = sizes[Number(b.dataset.size)];
    if (s && store) {
      store.resizeCanvas(s.w, s.h);
      store.commit('first-run-size', { coalesce: false });
    }
    markOnboarded();
    card.querySelectorAll('[data-size]').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
  }));
  card.querySelector('#fr-template').addEventListener('click', async () => {
    markOnboarded();
    card.remove();
    if (onPickTemplate) await onPickTemplate();
    else await ui?.openSheet?.('templates');
  });
  card.querySelector('#fr-empty').addEventListener('click', close);
  card.querySelector('#fr-preview').addEventListener('click', async () => {
    markOnboarded();
    card.remove();
    onPreview?.();
  });
  card.querySelector('#fr-export').addEventListener('click', async () => {
    markOnboarded();
    card.remove();
    await ui?.openSheet?.('export');
  });
  return card;
}
