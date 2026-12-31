// Language panel (req. 144): the localisation system's face. Each language shows its direction and
// the share of the interface it actually covers — counted from the dictionaries, not claimed.
// Every word here comes from the dictionary, so the screen where a person picks French is in French.
import { getLang, setLang, LOCALES, coverage, t } from '../../core/i18n.js';

export function languageSheet() {
  const active = getLang();
  const rows = coverage();
  const html = `
    <div class="group">
      <h3>${t('lgTitle')}</h3>
      <p class="small-note">${t('lgIntro')}</p>
      <div class="list-plain" id="lg-list">
        ${rows.map((r) => {
          const locale = LOCALES.find((l) => l.id === r.id) || {};
          const partial = r.percent < 100;
          return `<li style="display:block">
            <div class="row" style="gap:8px;align-items:baseline">
              <span style="flex:1">${r.name}${r.id === active ? ` <span class="small-note">(${t('lgCurrent')})</span>` : ''}</span>
              <span class="small-note">${r.dir.toUpperCase()} · ${r.percent}%${partial ? ` · ${t('lgMissing')} ${r.total - r.done}` : ''}</span>
              <button class="chip ${r.id === active ? 'on' : ''}" data-lang="${r.id}">${t('lgChoose')}</button>
            </div>
            <div style="height:6px;border-radius:999px;background:var(--panel-3);margin-top:6px;overflow:hidden">
              <div style="height:100%;width:${r.percent}%;background:${partial ? 'var(--accent)' : 'var(--ok)'}"></div>
            </div>
            ${partial ? `<div class="small-note" style="margin-top:4px">${t('lgMissingNote').replace('{n}', String(r.total - r.done))}</div>` : ''}
            ${locale.intl ? `<div class="small-note">${t('lgNumbers')}: ${new Intl.NumberFormat(locale.intl).format(1234.5)} · ${new Intl.DateTimeFormat(locale.intl, { dateStyle: 'short' }).format(new Date(2026, 11, 29))}</div>` : ''}
          </li>`;
        }).join('')}
      </div>
      <div class="small-note" id="lg-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${t('lgHowTitle')}</h3>
      <p class="small-note">${t('lgHowBody')}</p>
      <p class="small-note">${t('lgHowCount')}</p>
    </div>`;

  function bind(root) {
    const state = root.querySelector('#lg-state');
    root.querySelectorAll('[data-lang]').forEach((btn) => btn.addEventListener('click', () => {
      const next = setLang(btn.dataset.lang);
      if (state) state.textContent = t('saved');
      // The whole shell is rebuilt by the language-change listener; reopen this panel so the person
      // sees the same screen in the new language instead of being dropped back to the editor.
      setTimeout(() => window.__pixexls?.shell?.ui?.openSheet?.('language'), 60);
      return next;
    }));
  }
  return { title: t('lgSheetTitle'), html, bind };
}
