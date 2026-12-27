// About / honest status panel: what Phase 1 actually does, and what is still missing.
import { t } from '../../core/i18n.js';
import { VERSION, PHASE1_FEATURES, NOT_YET } from '../../core/status.js';

export function aboutSheet() {
  const rows = PHASE1_FEATURES.map((f) => `
    <li><span>${f.name}</span><span class="badge ${f.state === 'verified' ? 'ok' : 'wip'}">${t(f.state)}</span></li>`).join('');
  const notYet = NOT_YET.map((n) => `<li><span>${n}</span><span class="badge">${t('notStarted')}</span></li>`).join('');
  const html = `
    <div class="group">
      <h3>Pixexls · ${VERSION}</h3>
      <p class="small-note">${t('phase1')} — ${t('notYet')}.</p>
    </div>
    <div class="group">
      <h3>${t('features')}</h3>
      <ul class="list-plain">${rows}</ul>
    </div>
    <div class="group">
      <h3>${t('notYet')}</h3>
      <ul class="list-plain">${notYet}</ul>
    </div>`;
  return { title: t('about'), html, bind: () => {} };
}
