// Documentation hub (req. 251 · 261 · 262 · 265 · 390). One panel over the documents that ship with
// the product: it reads them from the site at open time, counts what is in them, and searches them.
// A document that cannot be loaded says so with the reason — an empty row would look like "nothing here".
import { getLang } from '../../core/i18n.js';
import { DOCS, CATEGORIES, loadDocs, searchDocs } from '../../engines/docs-hub.js';

export function docsHubSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  const catName = (id) => { const c = CATEGORIES.find((x) => x.id === id); return c ? (ar ? c.ar : c.en) : id; };

  const html = `
    <div class="group">
      <h3>${L('مركز المساعدة والتوثيق', 'Help center and documentation')}</h3>
      <p class="small-note">${L('المستندات دي هي ملفات المنتج نفسها — اللوحة بتقراها من الموقع وقت الفتح، والأرقام محسوبة من الملف مش مكتوبة هنا.', 'These are the product’s own documents — the panel reads them from the site when it opens, and the numbers are counted from the file, not typed here.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <input type="search" class="grow" id="dh-q" placeholder="${L('دوّر في كل المستندات: تصدير · PDF · اختصارات · حد', 'Search every document: export · PDF · shortcuts · limit')}">
      </div>
      <div class="small-note" id="dh-state" role="status" aria-live="polite">${L('بيحمّل المستندات…', 'Loading the documents…')}</div>
    </div>
    <div class="group" id="dh-hits" hidden></div>
    <div id="dh-list"></div>`;

  const bind = (root) => {
    const state = root.querySelector('#dh-state');
    const list = root.querySelector('#dh-list');
    const hitsBox = root.querySelector('#dh-hits');
    const input = root.querySelector('#dh-q');
    let loaded = [];

    const paint = () => {
      if (!list) return;
      const okDocs = loaded.filter((d) => d.ok);
      const sections = okDocs.reduce((n, d) => n + (d.sections ? d.sections.length : 0), 0);
      const failed = loaded.filter((d) => !d.ok);
      const words = okDocs.reduce((n, d) => n + String(d.text || '').split(/\s+/).filter(Boolean).length, 0);
      if (state) {
        state.textContent = `${okDocs.length}/${loaded.length} ${L('مستند', 'documents')} · ${sections} ${L('قسم', 'sections')} · ${words.toLocaleString(ar ? 'ar-EG' : 'en-GB')} ${L('كلمة', 'words')}${failed.length ? ` · ${L('فشل:', 'failed:')} ${failed.map((f) => `${f.id} (${f.reason})`).join(', ')}` : ''}`;
      }
      list.innerHTML = CATEGORIES.map((cat) => {
        const docs = loaded.filter((d) => d.cat === cat.id);
        if (!docs.length) return '';
        return `<div class="group"><h3>${esc(ar ? cat.ar : cat.en)}</h3>${docs.map((d) => {
          if (!d.ok) {
            return `<div class="row wrap" style="gap:6px;align-items:center;padding:6px 0">
              <b>${esc(ar ? d.ar : d.en)}</b>
              <span class="badge wip">${L('مش قادر أحمّله', 'could not load')}</span>
              <span class="small-note">${esc(d.reason)}</span></div>`;
          }
          const stats = d.stats
            ? `<p class="small-note">${L('من الملف:', 'From the file:')} <b>${d.stats.total}</b> ${L('بند', 'items')} · ${d.stats.by.map(([k, v]) => `${esc(k)} ${v}`).join(' · ')}</p>`
            : '';
          const body = d.sections.map((s) => `<details><summary>${esc(s.title)}</summary><pre class="doc-pre">${esc(s.body.slice(0, 4000))}${s.body.length > 4000 ? '\n…' : ''}</pre></details>`).join('');
          return `<details class="doc-block" data-doc="${esc(d.id)}"><summary><b>${esc(ar ? d.ar : d.en)}</b> <span class="small-note" dir="ltr">${esc(d.path)}</span> <span class="badge ok">${d.sections.length} ${L('قسم', 'sections')}</span></summary>${stats}<div style="margin-top:8px">${body}</div></details>`;
        }).join('')}</div>`;
      }).join('');
    };

    const runSearch = () => {
      if (!hitsBox) return;
      const q = String(input && input.value || '').trim();
      if (!q) { hitsBox.hidden = true; hitsBox.innerHTML = ''; return; }
      const hits = searchDocs(loaded.filter((d) => d.ok).map((d) => ({ ...d, title: ar ? d.ar : d.en })), q);
      hitsBox.hidden = false;
      hitsBox.innerHTML = `<h3>${L('نتائج البحث', 'Search results')} — ${hits.length}</h3>${hits.length
        ? `<ul class="list-plain">${hits.map((h) => `<li style="padding:6px 0"><b>${esc(h.doc)}</b> › ${esc(h.section)}<div class="small-note">${esc(h.text)}</div></li>`).join('')}</ul>`
        : `<p class="small-note">${L('مفيش نتائج في المستندات المحمّلة.', 'No matches in the loaded documents.')}</p>`}`;
    };

    if (input) input.addEventListener('input', runSearch);

    loadDocs().then((rows) => {
      loaded = rows;
      paint();
      runSearch();
    }).catch((err) => {
      if (state) state.textContent = `${L('فشل تحميل المستندات:', 'Could not load the documents:')} ${String(err && err.message || err).slice(0, 80)}`;
    });
  };

  return { title: L('مركز المساعدة والتوثيق', 'Help center and documentation'), html, bind };
}
