// Language panel (req. 144): the localisation system's face. Each language shows its direction and
// the share of the interface it actually covers — counted from the dictionaries, not claimed.
import { getLang, setLang, LOCALES, coverage, t } from '../../core/i18n.js';

export function languageSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const active = getLang();
  const rows = coverage();
  const html = `
    <div class="group">
      <h3>${L('لغة الواجهة', 'Interface language')}</h3>
      <p class="small-note">${L('اللغة بتغيّر نصوص الواجهة واتجاه الصفحة وخط الأرقام والتواريخ. التصميم نفسه مش بيتأثر.', 'The language changes the interface text, the page direction, and how numbers and dates are written. Your design is not affected.')}</p>
      <div class="list-plain" id="lg-list">
        ${rows.map((r) => {
          const locale = LOCALES.find((l) => l.id === r.id) || {};
          const partial = r.percent < 100;
          return `<li style="display:block">
            <div class="row" style="gap:8px;align-items:baseline">
              <span style="flex:1">${r.name}${r.id === active ? ` <span class="small-note">(${L('الحالية', 'current')})</span>` : ''}</span>
              <span class="small-note">${r.dir.toUpperCase()} · ${r.percent}%${partial ? ` · ${L('ناقص', 'missing')} ${r.total - r.done}` : ''}</span>
              <button class="chip ${r.id === active ? 'on' : ''}" data-lang="${r.id}">${L('اختار', 'Choose')}</button>
            </div>
            <div style="height:6px;border-radius:999px;background:var(--panel-3);margin-top:6px;overflow:hidden">
              <div style="height:100%;width:${r.percent}%;background:${partial ? 'var(--accent)' : 'var(--ok)'}"></div>
            </div>
            ${partial ? `<div class="small-note" style="margin-top:4px">${L(`الناقص بيظهر بالإنجليزي — مش مفتاح فاضي. (${r.total - r.done} نص لسه إنجليزي)`, `Missing text falls back to English — never a blank key. (${r.total - r.done} strings still in English)`)}</div>` : ''}
            ${locale.intl ? `<div class="small-note">${L('الأرقام والتواريخ', 'Numbers and dates')}: ${new Intl.NumberFormat(locale.intl).format(1234.5)} · ${new Intl.DateTimeFormat(locale.intl, { dateStyle: 'short' }).format(new Date(2026, 11, 29))}</div>` : ''}
          </li>`;
        }).join('')}
      </div>
      <div class="small-note" id="lg-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${L('إزاي بتتضاف لغة', 'How a language gets added')}</h3>
      <p class="small-note">${L('اللغة = سجل في LOCALES (الاسم، الاتجاه، تنسيق الأرقام والتواريخ، الخط) + قاموس. مفيش مكان في الواجهة بيسأل «عربي ولا إنجليزي؟» — بيسأل اللغة عن اتجاهها وتنسيقها.', 'A language is one record in LOCALES (name, direction, number and date format, font) plus a dictionary. No screen asks “Arabic or English?” any more — it asks the locale for its direction and formats.')}</p>
      <p class="small-note">${L('المقياس فوق بيتحسب من القواميس نفسها، فمستحيل لغة تظهر ١٠٠٪ وهي ناقصة. واللغة الناقصة مش بتتعرض أصلًا لحد ما تكمل — لغة في القائمة بمعنى «مدعومة»، مش «فيها شوية».', 'The coverage above is counted from the dictionaries themselves, so a language cannot show 100% while it is missing strings. An unfinished language is not offered at all until it is complete — a language in this list means supported, not “partly there”.')}</p>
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
  return { title: L('اللغة', 'Language'), html, bind };
}
