// Open-source compliance panel (req. 443): every shipped third-party component, its licence, and whether
// the licence document records it. It reads docs/LICENSES.md from the site, so the check follows the file.
import { getLang } from '../../core/i18n.js';
import { audit, VENDORED } from '../../engines/oss-compliance.js';

export function ossSheet(deps = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  const open = deps.openSheet || (() => {});

  const html = `
    <div class="group">
      <h3>${L('التزام المصادر المفتوحة', 'Open-source compliance')}</h3>
      <p class="small-note">${L('كل مكوّن خارجي بيتشحن مع البرنامج، ترخيصه، وهل مستند التراخيص بيسجّله فعلًا. الفحص بيقرا `docs/LICENSES.md` من الموقع — يعني لو المستند اتغيّر، النتيجة تتغيّر.', 'Every third-party component shipped with the program, its licence, and whether the licence document actually records it. The check reads docs/LICENSES.md from the site, so the result follows the file.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="os-check">${L('افحص', 'Check')}</button>
        <button class="chip" id="os-open-doc">${L('افتح مستند التراخيص', 'Open the licence document')}</button>
      </div>
      <div class="small-note" id="os-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group"><div id="os-list"></div></div>`;

  const bind = (root) => {
    const state = root.querySelector('#os-state');
    const list = root.querySelector('#os-list');

    const paint = async () => {
      if (state) state.textContent = L('بيفحص…', 'Checking…');
      let md = '';
      try {
        const res = await fetch(`docs/LICENSES.md?v=${Date.now()}`, { cache: 'no-store' });
        md = res.ok ? await res.text() : '';
      } catch { md = ''; }
      const result = audit(md);
      if (state) {
        state.textContent = md
          ? (result.ok
            ? L(`كل المكوّنات موثّقة (${VENDORED.length} مكوّن · ${result.rows} صف في المستند).`, `Every component is documented (${VENDORED.length} components · ${result.rows} rows in the document).`)
            : L(`${result.missing.length} مكوّن مشحون ومش موثّق في مستند التراخيص.`, `${result.missing.length} shipped components are not in the licence document.`))
          : L('مش قادر أحمّل مستند التراخيص — الفحص مش مكتمل.', 'Could not load the licence document — the check is incomplete.');
      }
      if (!list) return;
      list.innerHTML = VENDORED.map((v) => {
        const row = result.found.find((f) => f.id === v.id);
        return `<div class="row wrap" data-os-row="${esc(v.id)}" style="gap:8px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--line)">
          <b style="flex:1;min-width:140px">${esc(v.name)}</b>
          <span class="badge ${row ? 'ok' : 'wip'}">${row ? L('موثّق', 'documented') : L('مش موثّق', 'not documented')}</span>
          <span class="small-note" dir="ltr">${esc(v.license)}</span>
          <div class="small-note" style="flex-basis:100%">${esc(ar ? v.why : v.why)} ${v.source ? `· <a href="${esc(v.source)}" target="_blank" rel="noopener">${esc(v.source)}</a>` : ''}</div>
          <div class="small-note" style="flex-basis:100%" dir="ltr">${esc(v.path)}${v.version && v.version !== '—' ? ` · v${esc(v.version)}` : ''}</div>
        </div>`;
      }).join('');
    };

    root.querySelector('#os-check')?.addEventListener('click', paint);
    root.querySelector('#os-open-doc')?.addEventListener('click', () => open('docsHub'));
    paint();
  };

  return { title: L('التزام المصادر المفتوحة', 'Open-source compliance'), html, bind };
}
