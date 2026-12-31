// Diagnosis and suggestions — every finding is a measurement with a reason, and every suggestion
// carries the numbers it would change. Nothing here says a design is "bad": a different choice is
// not a fault, so findings are ranked by how much they hurt reading or balance, with a confidence.

import { verdictFor, ruleById } from './design-knowledge.js';

// Every finding names the rule it came from, and the rule decides what the finding may call itself.
// Most of these rules are unofficial or under review in the source, so most findings come out as a
// SUGGESTION — that is the honest result, not a downgrade to hide.
const ISSUE_RULES = {
  contrast: ['r21'],
  margin: ['r24', 'r144', 'r132'],
  balance: ['r21'],
  nearAlign: ['r8'],
  empty: ['r21'],
  crowded: ['r21'],
  textSize: ['r1', 'r5']
};

function cite(issue) {
  const key = String(issue.id).split(':')[0];
  const rules = ISSUE_RULES[key] || [];
  return { ...issue, rules, verdict: verdictFor(rules) };
}

// The numbers a suggestion moves toward, read out of the knowledge base rather than invented here.
export function specFor(kind) {
  const ids = kind === 'geometry' ? ['r24'] : kind === 'typography' ? ['r1', 'r5'] : [];
  const found = ids.map(ruleById).filter(Boolean).map((r) => `${r.id}: ${r.value || r.text}`);
  return found.length ? found.join(' · ') : '';
}

const textLayers = (doc) => (doc.layers || []).filter((l) => l.type === 'text' && l.visible !== false);

function box(l) {
  return { x: Math.round(l.x), y: Math.round(l.y), w: Math.round(l.w || 0), h: Math.round(l.h || 0) };
}

// A text layer is unreadable on mobile below roughly 1.5% of the canvas height (≈16px on a 1080
// canvas at phone zoom) — a starting point, not a law.
export function diagnose({ doc, analysis } = {}) {
  const issues = [];
  if (!doc || !analysis) return { issues, version: 1 };
  const g = analysis.geometry;
  const c = analysis.colors;
  const neg = analysis.negative;
  const short = Math.min(doc.width, doc.height);

  if (c && c.lowContrast) {
    issues.push({
      id: 'contrast', kind: 'contrast', severity: 2, confidence: 0.8,
      where: null,
      title: 'تباين ضعيف مع الخلفية',
      why: `أقل تباين بين لونين في التصميم ${c.contrast.min}:1 — أقل من ٣:١، والنص أو العنصر ممكن يضيع على الشاشة.`,
      fix: 'غيّر لون النص لعكس الخلفية (أبيض/أسود) أو افتح/غمّق الخلفية.'
    });
  }

  if (g && g.contentLayers > 0) {
    const minMargin = Math.min(g.margins.left, g.margins.top, g.margins.right, g.margins.bottom);
    if (minMargin < short * 0.02) {
      issues.push({
        id: 'margin', kind: 'geometry', severity: 2, confidence: 0.9,
        where: null,
        title: 'عنصر لازق في الحد',
        why: `أقل هامش ${minMargin}px من ${short}px — أقل من ٢٪، وده بيتقص في الطباعة أو على شاشات فيها حواف.`,
        fix: `زوّد الهوامش لأربعة جوانب على الأقل ${Math.round(short * 0.04)}px.`
      });
    }
    if (Math.abs(g.balance.horizontal) > 0.25 || Math.abs(g.balance.vertical) > 0.25) {
      issues.push({
        id: 'balance', kind: 'composition', severity: 1, confidence: 0.6,
        where: null,
        title: 'الوزن البصري مايل',
        why: `مركز الثقل أفقي ${g.balance.horizontal} ورأسي ${g.balance.vertical} (٠ = في النص) — ممكن يكون مقصود، وممكن يكون تراكم عناصر.`,
        fix: 'حرّك عنصر واحد للجهة الأقل وزنًا، أو كبّر عنصر صغير في الجهة الفاضية.'
      });
    }
  }

  const near = [];
  const layers = (doc.layers || []).filter((l) => l.visible !== false && l.w > 0 && l.h > 0);
  for (let i = 0; i < layers.length; i++) {
    for (let j = i + 1; j < layers.length; j++) {
      const d = Math.abs(layers[i].x - layers[j].x);
      if (d > 0 && d <= 4) near.push([layers[i].id, layers[j].id, Math.round(d)]);
    }
  }
  if (near.length) {
    issues.push({
      id: 'nearAlign', kind: 'geometry', severity: 1, confidence: 0.75,
      where: near[0].slice(0, 2),
      title: 'محاذاة شبه متطابقة',
      why: `${near.length} زوج من الطبقات حافّتهم مختلفة بـ${near[0][2]}px بس — العين بتقراها غلطة مش اختيار.`,
      fix: 'وحّد الحافة على قيمة واحدة.'
    });
  }

  if (neg) {
    const biggest = neg.regions[0];
    if (biggest && biggest.share >= 0.55) {
      issues.push({
        id: 'empty', kind: 'composition', severity: 1, confidence: 0.5,
        where: biggest,
        title: 'مساحة فاضية كبيرة',
        why: `${(biggest.share * 100).toFixed(1)}% من التصميم فراغ واحد كبير (${biggest.w}×${biggest.h}). الفراغ مش خطأ — بس لو مش مقصود، ده مكان يحط فيه عنوان أو عنصر.`,
        fix: 'حط عنوان أو عنصر في الفراغ، أو كبّر العنصر الأساسي.'
      });
    } else if (neg.coverage < 0.08 && layers.length >= 4) {
      issues.push({
        id: 'crowded', kind: 'composition', severity: 2, confidence: 0.65,
        where: null,
        title: 'التصميم مزدحم',
        why: `الفراغات ${(neg.coverage * 100).toFixed(1)}% بس مع ${layers.length} طبقة — العين مش لاقية مكان ترتاح فيه.`,
        fix: 'شيل أو صغّر عنصر، أو زوّد المسافات بين العناصر.'
      });
    }
  }

  for (const t of textLayers(doc)) {
    const size = Number(t.size) || 0;
    if (size && size < doc.height * 0.015) {
      issues.push({
        id: `textSize:${t.id}`, kind: 'typography', severity: 2, confidence: 0.85,
        where: { ...box(t), layerId: t.id },
        title: 'نص صغير على الموبايل',
        why: `حجم الخط ${size}px = ${((size / doc.height) * 100).toFixed(2)}% من ارتفاع التصميم — أقل من ١٫٥٪، صعب يتقري على شاشة موبايل.`,
        fix: `كبّر الخط لـ${Math.round(doc.height * 0.025)}px على الأقل.`
      });
    }
  }

  issues.sort((a, b) => b.severity - a.severity || b.confidence - a.confidence);
  return { issues: issues.map(cite), version: 2 };
}

// Each suggestion is a concrete, reversible change with the numbers before and after.
export function suggestFixes({ doc, analysis, diagnosis } = {}) {
  const out = [];
  if (!doc || !analysis) return { suggestions: out };
  const g = analysis.geometry;
  const c = analysis.colors;
  const issues = (diagnosis && diagnosis.issues) || diagnose({ doc, analysis }).issues;

  for (const issue of issues) {
    if (issue.kind === 'geometry' && issue.id === 'margin') {
      const target = Math.round(Math.min(doc.width, doc.height) * 0.04);
      const moves = (doc.layers || []).filter((l) => l.visible !== false && l.w > 0 && l.h > 0)
        .filter((l) => l.x < target || l.y < target || doc.width - (l.x + l.w) < target || doc.height - (l.y + l.h) < target)
        .slice(0, 6)
        .map((l) => ({
          id: l.id,
          from: { x: Math.round(l.x), y: Math.round(l.y) },
          to: {
            x: Math.max(target, Math.min(doc.width - target - l.w, Math.round(l.x))),
            y: Math.max(target, Math.min(doc.height - target - l.h, Math.round(l.y)))
          }
        }));
      if (moves.length) {
        out.push({
          id: 'fix-margin', kind: 'geometry', confidence: 0.8,
          rules: ['r24'], spec: specFor('geometry'), verdict: verdictFor(['r24']),
          title: 'رتّب الهوامش',
          why: `يرفع أقل هامش من ${Math.min(g.margins.left, g.margins.top, g.margins.right, g.margins.bottom)}px لـ${target}px.`,
          changes: moves.map((m) => ({ layerId: m.id, before: m.from, after: m.to }))
        });
      }
    }
    if (issue.kind === 'contrast' && c) {
      const bg = c.background ? c.background.rgb : [255, 255, 255];
      const light = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255 > 0.55;
      const target = light ? '#141414' : '#FFFFFF';
      const changes = textLayers(doc).filter((t) => String(t.color || '').toUpperCase() !== target)
        .map((t) => ({ layerId: t.id, before: { color: t.color }, after: { color: target } }));
      if (changes.length) {
        out.push({
          id: 'fix-contrast', kind: 'colour', confidence: 0.7,
          rules: ['r21'], spec: specFor('colour'), verdict: verdictFor(['r21']),
          title: 'ارفع تباين النص',
          why: `النص هيبقى ${target} على خلفية ${c.background ? c.background.hex : '#FFFFFF'} — تباين ${target === '#141414' ? 'أعلى' : 'أوضح'} من الحالي.`,
          changes
        });
      }
    }
    if (issue.kind === 'composition' && issue.id === 'balance') {
      const dx = Math.round((0 - g.balance.horizontal) * doc.width * 0.5);
      if (Math.abs(dx) >= 8) {
        out.push({
          id: 'fix-balance', kind: 'composition', confidence: 0.45,
          rules: ['r21'], spec: specFor('composition'), verdict: verdictFor(['r21']),
          title: 'عدّل التوازن',
          why: `إزاحة ${dx}px للجهة الأقل وزنًا تقرّب مركز الثقل من المنتصف.`,
          changes: (doc.layers || []).filter((l) => l.visible !== false && l.w > 0).slice(0, 8).map((l) => ({
            layerId: l.id,
            before: { x: Math.round(l.x) },
            after: { x: Math.round(Math.max(0, Math.min(doc.width - l.w, l.x + dx))) }
          }))
        });
      }
    }
  }
  return { suggestions: out };
}

// Preview returns the document shape that Apply would produce, without touching the store.
export function previewSuggestion(doc, suggestion) {
  if (!doc || !suggestion) return null;
  const byId = new Map((doc.layers || []).map((l) => [l.id, l]));
  return (suggestion.changes || []).map((ch) => {
    const layer = byId.get(ch.layerId);
    return { layerId: ch.layerId, name: layer ? layer.name : ch.layerId, before: ch.before, after: ch.after };
  });
}

// Apply runs the change through the store so it lands in history and can be undone.
export function applySuggestion(store, suggestion) {
  if (!store || !suggestion || !suggestion.changes) return { ok: false, reason: 'nothing' };
  let applied = 0;
  for (const ch of suggestion.changes) {
    const layer = (store.doc.layers || []).find((l) => l.id === ch.layerId);
    if (!layer) continue;
    const patch = { ...ch.after };
    store.updateLayer(ch.layerId, patch, { commit: false });
    applied += 1;
  }
  if (!applied) return { ok: false, reason: 'noLayers' };
  store.commit(`suggestion:${suggestion.id}`);
  return { ok: true, applied };
}
