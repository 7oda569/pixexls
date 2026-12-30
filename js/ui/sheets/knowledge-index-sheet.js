// Project knowledge index panel (req. 247): one search over everything the project knows about itself.
// Every result says where it came from and opens the panel that owns it — a hit is a way in.
import { getLang } from '../../core/i18n.js';
import { buildIndex, counts, search, KINDS, PANEL } from '../../engines/project-knowledge.js';

export function knowledgeIndexSheet(store, deps = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  const open = deps.openSheet || (() => {});

  const html = `
    <div class="group">
      <h3>${L('فهرس معرفة المشروع', 'Project knowledge index')}</h3>
      <p class="small-note">${L('بحث واحد في كل اللي المشروع عارفه عن نفسه: قرارات التحرير وتعليقاتك عليها · نسخ المعرفة · المراجع المحفوظة · القرارات الهندسية · نسخ البرومبت.', 'One search across everything the project knows about itself: edit decisions and your notes on them · knowledge versions · saved references · architecture decisions · prompt versions.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <input type="search" class="grow" id="ki-q" placeholder="${L('دوّر: لون · خط · قرار · مرجع', 'Search: colour · font · decision · reference')}">
        <button class="btn primary" id="ki-build">${L('حدّث الفهرس', 'Refresh the index')}</button>
      </div>
      <div class="small-note" id="ki-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group"><div id="ki-hits"></div></div>`;

  const bind = (root) => {
    const state = root.querySelector('#ki-state');
    const hits = root.querySelector('#ki-hits');
    const input = root.querySelector('#ki-q');
    let items = [];

    const paint = () => {
      const c = counts(items);
      const parts = Object.entries(KINDS).map(([k, label]) => `${ar ? label.ar : label.en}: ${c[k] || 0}`).join(' · ');
      if (state) state.textContent = L(`${items.length} عنصر في الفهرس — ${parts}`, `${items.length} items — ${parts}`);
      const q = String(input && input.value || '').trim();
      if (!hits) return;
      if (!q) { hits.innerHTML = `<p class="small-note">${L('اكتب كلمة للبحث، أو اضغط «حدّث الفهرس» بعد أي تعديل.', 'Type a word to search, or press “Refresh the index” after an edit.')}</p>`; return; }
      const rows = search(items, q);
      hits.innerHTML = rows.length ? rows.map((r) => `
        <div class="row wrap" data-ki-hit="${esc(r.id)}" style="gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line)">
          <span class="small-note">${esc(ar ? KINDS[r.kind].ar : KINDS[r.kind].en)}</span>
          <b style="flex:1;min-width:0">${esc(r.title)}</b>
          <button class="chip" data-ki-open="${esc(r.kind)}">${L('افتح', 'Open')}</button>
          <div class="small-note" style="flex-basis:100%">${esc(r.snippet)}</div>
        </div>`).join('')
        : `<p class="small-note">${L('مفيش حاجة بالكلمة دي في اللي المشروع عارفه.', 'Nothing in the project knowledge matches that.')}</p>`;
      hits.querySelectorAll('[data-ki-open]').forEach((b) => b.addEventListener('click', () => {
        const panel = PANEL[b.dataset.kiOpen];
        if (panel) open(panel);
      }));
    };

    const rebuild = () => { items = buildIndex(store); paint(); };
    root.querySelector('#ki-build')?.addEventListener('click', rebuild);
    if (input) input.addEventListener('input', paint);
    rebuild();
  };

  return { title: L('فهرس معرفة المشروع', 'Project knowledge index'), html, bind };
}
