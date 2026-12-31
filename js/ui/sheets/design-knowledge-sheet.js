// The design knowledge base, as a panel: 30 principles with how each one is measured, 14 design
// categories with their specs, and — shown, not hidden — the eight places the source contradicts
// itself. Every judgement the analyser makes can point at a rule id from here.
import { getLang } from '../../core/i18n.js';
import { PRINCIPLES, CATEGORIES, RULES, counts, conflicts, verdictFor, verdictLabel, ruleById } from '../../engines/design-knowledge.js';

export function designKnowledgeSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const c = counts();
  const gaps = conflicts();
  // The source mixes arrays, strings and nested objects for the same field, so nothing here may
  // assume a shape: read whatever is there and print it readably.
  const sizeLabel = (x) => (x && x.w && x.h ? `${x.label || ''} ${x.w}×${x.h}`.trim() : '');
  const asList = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? (sizeLabel(x) || JSON.stringify(x)) : String(x)))
    : v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k}: ${Array.isArray(x) ? asList(x).join(' · ') : typeof x === 'object' ? JSON.stringify(x) : x}`)
    : v ? [String(v)] : []);
  const asText = (v) => asList(v).join(' · ');
  const bySection = new Map();
  for (const r of RULES) bySection.set(r.section, (bySection.get(r.section) || 0) + 1);

  const html = `
    <div class="group">
      <h3>${L('قاعدة معرفة التصميم', 'Design knowledge base')}</h3>
      <p class="small-note">${L('مستخرجة من «الدستور» بتاعك — مش معايير مخترعة. كل مبدأ فيه إزاي بيتقاس، وكل نوع تصميم فيه مقاساته وهوامشه.', 'Taken from your own «الدستور» — not invented standards. Every principle says how it is measured, and every design category carries its sizes and margins.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <span class="chip" style="cursor:default">${L('مبادئ', 'Principles')} ${c.principles}</span>
        <span class="chip" style="cursor:default">${L('أنواع', 'Categories')} ${c.categories}</span>
        <span class="chip" style="cursor:default">${L('قواعد', 'Rules')} ${c.rules}</span>
        <span class="chip" style="cursor:default">${L('تحت مراجعة', 'Needs review')} ${c.needsReview}</span>
        <span class="chip" style="cursor:default">${L('مصدر غير رسمي', 'Unofficial source')} ${c.unofficial}</span>
      </div>
    </div>

    <div class="group">
      <h3>${L('المبادئ وإزاي بتتقاس', 'Principles and how they are measured')}</h3>
      <div class="row" style="margin-top:6px">
        <select class="sel" id="dk-principle" aria-label="${L('مبدأ', 'Principle')}">
          ${PRINCIPLES.map((p) => `<option value="${p.id}">${ar ? p.nameAr : p.nameEn}</option>`).join('')}
        </select>
      </div>
      <div class="small-note" id="dk-principle-info" style="margin-top:8px"></div>
    </div>

    <div class="group">
      <h3>${L('أنواع التصميم ومقاساتها', 'Design categories and their specs')}</h3>
      <div class="row" style="margin-top:6px">
        <select class="sel" id="dk-category" aria-label="${L('نوع', 'Category')}">
          ${CATEGORIES.map((x) => `<option value="${x.id}">${ar ? x.nameAr : x.nameEn}</option>`).join('')}
        </select>
      </div>
      <div class="small-note" id="dk-category-info" style="margin-top:8px"></div>
    </div>

    <div class="group">
      <h3>${L('القواعد اللي فيها تعارض', 'Where the source contradicts itself')} (${gaps.length})</h3>
      <p class="small-note">${L('معروضة زي ما هي — البرنامج مش بيختار صامت.', 'Shown as they are — the app does not quietly pick a side.')}</p>
      <ul class="list-plain">${gaps.map((g) => `<li style="display:block;margin-bottom:6px" class="small-note">• ${g.text}</li>`).join('')}</ul>
    </div>

    <div class="group">
      <h3>${L('تلات درجات للحكم', 'Three tiers of judgement')}</h3>
      <p class="small-note">${L('مخالف لمعيار عالمي (القاعدة رسمية) · مخالف لقاعدة من قواعدك (قاعدتك، ومصدرها مش رسمي) · اقتراح (مفيش قاعدة، أو القاعدة تحت المراجعة). كل حكم بيذكر القاعدة اللي بنى عليها.', 'Breaks a global standard (official rule) · breaks one of your own rules (your rule, unofficial source) · suggestion (no rule, or the rule is under review). Every judgement names the rule it came from.')}</p>
      <div class="small-note" id="dk-verdict"></div>
    </div>`;

  function bind(root) {
    const paintPrinciple = (id) => {
      const box = root.querySelector('#dk-principle-info');
      const p = PRINCIPLES.find((x) => x.id === id);
      if (!box || !p) return;
      box.innerHTML = `<b>${ar ? p.nameAr : p.nameEn}</b> — ${ar ? p.whatItIs : p.summaryEn}<br><b>${L('إزاي بتتقاس', 'How it is measured')}</b>: ${p.howToMeasure}<br><b>${L('المدى المقبول', 'Good range')}</b>: ${p.goodRange || '—'}<br><b>${L('أخطاء شائعة', 'Common mistakes')}</b>: ${asText(p.commonMistakes) || '—'}`;
    };
    const paintCategory = (id) => {
      const box = root.querySelector('#dk-category-info');
      const x = CATEGORIES.find((k) => k.id === id);
      if (!box || !x) return;
      const specs = asText(x.specs) || '—';
      box.innerHTML = `<b>${ar ? x.nameAr : x.nameEn}</b> — ${x.purpose}<br><b>${L('التكوين الشائع', 'Common structure')}</b>: ${asText(x.commonStructure)}<br><b>${L('المقاسات', 'Specs')}</b>: ${specs}<br><b>${L('قائمة التحقق', 'Checklist')}</b>: ${asText(x.checklist)}`;
    };
    root.querySelector('#dk-principle')?.addEventListener('change', (e) => paintPrinciple(e.target.value));
    root.querySelector('#dk-category')?.addEventListener('change', (e) => paintCategory(e.target.value));
    paintPrinciple(root.querySelector('#dk-principle')?.value || (PRINCIPLES[0] && PRINCIPLES[0].id));
    paintCategory(root.querySelector('#dk-category')?.value || (CATEGORIES[0] && CATEGORIES[0].id));
    // The three tiers, each shown with a real rule from the base rather than described in the abstract.
    const box = root.querySelector('#dk-verdict');
    if (box) {
      const pick = (f) => RULES.find(f);
      const cases = [
        ['معيار عالمي', pick((r) => r.officialSource === true && !r.needsReview)],
        ['قاعدة من قواعدك', pick((r) => r.officialSource === false && !r.needsReview)],
        ['تحت المراجعة', pick((r) => r.needsReview)]
      ];
      box.innerHTML = cases.filter(([, r]) => r).map(([name, r]) => {
        const v = verdictFor([r.id]);
        return `<div style="margin-bottom:6px">${name}: ${r.id} → <b>${verdictLabel(v.kind, ar)}</b> — ${v.why}</div>`;
      }).join('');
    }
  }

  return { title: L('معرفة التصميم', 'Design knowledge'), html, bind };
}
