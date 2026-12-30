// Dependency panel (req. 204): the document as a graph — layers, groups and outside resources — and a
// "what breaks if this goes" answer for any node, computed from the edges, not guessed.
import { getLang } from '../../core/i18n.js';
import { buildGraph, impactOf, whyLabel } from '../../engines/dependency-graph.js';

export function dependencySheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  const html = `
    <div class="group">
      <h3>${L('خريطة الاعتماد', 'Dependency map')}</h3>
      <p class="small-note">${L('مين بيعتمد على مين جوه التصميم: الطبقات اللي بتتقص على غيرها، أعضاء المجموعات، والخطوط والصور والمصادر اللي كل طبقة محتاجاها. وكل صف فيه «لو حذفته» بيقول اللي هيتكسر.', 'Who depends on what inside this design: layers clipped to other layers, group members, and the fonts, images and sources each layer needs. Every row answers “if this goes”.')}</p>
      <div class="row wrap" style="gap:8px;align-items:center;margin-top:8px">
        <input type="search" class="grow" id="dg-q" placeholder="${L('دوّر على طبقة أو أصل…', 'Find a layer or a resource…')}">
        <button class="btn primary" id="dg-scan">${L('ابني الخريطة', 'Build the map')}</button>
      </div>
      <div class="small-note" id="dg-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group"><div id="dg-list"></div></div>`;

  const bind = (root) => {
    const state = root.querySelector('#dg-state');
    const list = root.querySelector('#dg-list');
    const input = root.querySelector('#dg-q');
    let graph = null;

    const paint = () => {
      if (!graph || !list) return;
      const q = String(input && input.value || '').trim().toLowerCase();
      const rows = graph.nodes
        .map((n) => ({ n, deps: graph.dependents.get(n.id) || [] }))
        .filter(({ n, deps }) => !q || String(n.name).toLowerCase().includes(q) || deps.length > 0 && deps.some((d) => String(d.why).includes(q)))
        .sort((a, b) => b.deps.length - a.deps.length);
      if (!rows.length) { list.innerHTML = `<p class="small-note">${L('مفيش حاجة بالاسم ده.', 'Nothing by that name.')}</p>`; return; }
      list.innerHTML = rows.map(({ n, deps }) => {
        const kind = n.kind === 'group' ? L('مجموعة', 'group') : n.kind === 'resource' ? L('أصل', 'resource') : L('طبقة', 'layer');
        const impact = impactOf(graph, n.id);
        return `<div class="row wrap" data-dg-node="${esc(n.id)}" style="gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line)">
          <span class="small-note">${esc(kind)}</span>
          <b dir="auto" style="flex:1;min-width:0">${esc(n.name)}</b>
          <span class="badge ${deps.length ? 'ok' : ''}">${deps.length} ${L('بيعتمد عليه', 'depend on it')}</span>
          <button class="chip" data-dg-impact="${esc(n.id)}">${L('لو حذفته', 'If it goes')}</button>
        </div>
        <div class="small-note" data-dg-out="${esc(n.id)}" hidden></div>`;
      }).join('');
      list.querySelectorAll('[data-dg-impact]').forEach((b) => b.addEventListener('click', () => {
        const out = list.querySelector(`[data-dg-out="${CSS.escape(b.dataset.dgImpact)}"]`);
        if (!out) return;
        const impact = impactOf(graph, b.dataset.dgImpact);
        out.hidden = false;
        out.innerHTML = impact.total
          ? `${L('لو اتحذف:', 'If removed:')} ${impact.byReason.map((r) => `${r.names.length} — ${esc(whyLabel(r.why, ar))} (${r.names.map((x) => esc(x)).join(' · ')})`).join(' — ')}`
          : L('مفيش حاجة بتعتمد عليه — حذفه مش بيكسر حاجة تانية.', 'Nothing depends on it — removing it breaks nothing else.');
      }));
    };

    const scan = () => {
      graph = buildGraph(store.doc);
      const layers = graph.nodes.filter((n) => n.kind === 'layer').length;
      const groups = graph.nodes.filter((n) => n.kind === 'group').length;
      const res = graph.nodes.filter((n) => n.kind === 'resource').length;
      const clip = graph.edges.filter((e) => e.why === 'clip').length;
      if (state) {
        state.textContent = L(`${layers} طبقة · ${groups} مجموعة · ${res} أصل · ${graph.edges.length} رابط اعتماد (${clip} قصّ على طبقة)`,
          `${layers} layers · ${groups} groups · ${res} resources · ${graph.edges.length} dependency links (${clip} clipping)`);
      }
      paint();
    };

    root.querySelector('#dg-scan')?.addEventListener('click', scan);
    input?.addEventListener('input', paint);
    scan();
  };

  return { title: L('خريطة الاعتماد', 'Dependency map'), html, bind };
}
