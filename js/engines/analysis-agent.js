// Analysis agent (req. 44): read the design, say what works, what does not, and how to improve it.
//
// The measurement already exists in this program (diagnose + the pixel analysis). What the model adds is
// judgement in words — so the model is never allowed to be the source of a number. Every sentence it
// writes has to quote a number that is already in the brief; a sentence with an invented number is
// dropped and shown as dropped. Without a provider the agent still answers from the local diagnosis, and
// says so, so the panel never dead-ends.
import { measureCurrent } from './reference-analysis.js';
import { diagnose, suggestFixes } from './design-diagnosis.js';
import { callAI } from './ai-router.js';

export function collectFacts(doc, analysis, diagnosis) {
  const facts = [];
  const add = (key, label, value, unit = '') => {
    if (value == null || Number.isNaN(value)) return;
    facts.push({ key, label, value: Math.round(value * 100) / 100, unit });
  };
  add('layers', 'عدد الطبقات', (doc?.layers || []).length);
  add('width', 'عرض اللوحة', doc?.width, 'px');
  add('height', 'ارتفاع اللوحة', doc?.height, 'px');
  const g = analysis?.geometry;
  if (g) {
    add('contentLayers', 'طبقات فيها محتوى', g.contentLayers);
    add('minMargin', 'أقل هامش', Math.min(g.margins?.left ?? 0, g.margins?.top ?? 0, g.margins?.right ?? 0, g.margins?.bottom ?? 0), 'px');
  }
  const c = analysis?.colors;
  if (c) {
    add('paletteSize', 'عدد الألوان', (c.palette || []).length);
    if (c.contrast) add('minContrast', 'أقل تباين', c.contrast.min, ':1');
  }
  add('issues', 'عدد الملاحظات المحسوبة', (diagnosis?.issues || []).length);
  return facts;
}

export function brief(store) {
  const analysis = measureCurrent(store);
  if (!analysis || !analysis.ok) return { ok: false, reason: 'nothing-to-measure' };
  const doc = store?.doc;
  const diagnosis = diagnose({ doc, analysis });
  return { ok: true, analysis, diagnosis, facts: collectFacts(doc, analysis, diagnosis) };
}

const SYSTEM = [
  'أنت ناقد تصميم جرافيك. عندك قياسات محسوبة من البرنامج نفسه.',
  'قواعد صارمة:',
  '1) كل سطر تكتبه لازم يذكر رقم موجود في القياسات. ممنوع تخترع أي رقم.',
  '2) اكتب بالعربي، سطر واحد لكل نقطة، من غير مقدمات.',
  '3) التنسيق بالظبط: سطر يبدأ بـ«شغال:» ثم سطر «مشكلة:» ثم سطر «تحسين:». ثلاث لكل نوع كحد أقصى.',
  '4) لو القياسات مش كفاية تقول حاجة، اكتب «مشكلة: القياسات مش كفاية للحكم على كذا» بدل التخمين.'
].join('\n');

export function buildMessages(b) {
  const lines = b.facts.map((f) => `- ${f.label}: ${f.value}${f.unit}`);
  const issues = (b.diagnosis?.issues || []).map((i) => `- [${i.severity}] ${i.title}: ${i.why} → ${i.fix}`);
  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: `القياسات:\n${lines.join('\n')}\n\nملاحظات محسوبة:\n${issues.join('\n') || 'مفيش'}` }
  ];
}

// Every number a sentence uses has to be one of the measured values. This is the whole difference
// between an opinion and a verdict.
export function validateClaims(text, facts) {
  const known = new Set(facts.map((f) => String(f.value)));
  const knownRounded = new Set(facts.map((f) => String(Math.round(f.value))));
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const kept = [];
  const dropped = [];
  for (const line of lines) {
    // "2.1:1" is one number with a unit, not two numbers: the ratio suffix must not read as a value.
    const cleaned = line.replace(/(\d+(?:[.,]\d+)?)\s*:\s*1/g, '$1');
    const nums = (cleaned.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(',', '.'));
    const bad = nums.filter((n) => !known.has(n) && !knownRounded.has(String(Math.round(Number(n)))));
    if (nums.length === 0) { dropped.push({ line, why: 'no-number' }); continue; }
    if (bad.length) { dropped.push({ line, why: 'number-not-in-brief', numbers: bad }); continue; }
    const kind = /^شغال/.test(line) ? 'works' : /^مشكلة/.test(line) ? 'problem' : /^تحسين/.test(line) ? 'fix' : 'note';
    kept.push({ kind, text: line.replace(/^(شغال|مشكلة|تحسين)\s*[:：]\s*/, ''), numbers: nums });
  }
  return { kept, dropped };
}

export function localVerdict(b) {
  const issues = (b.diagnosis?.issues || []).slice().sort((a, z) => z.severity - a.severity);
  const works = [];
  const facts = Object.fromEntries(b.facts.map((f) => [f.key, f]));
  if (facts.layers && facts.layers.value > 0) works.push({ kind: 'works', text: `فيه ${facts.layers.value} طبقة في المستند، يعني التصميم مبني مش صفحة فاضية.` });
  if (facts.minContrast && facts.minContrast.value >= 4.5) works.push({ kind: 'works', text: `أقل تباين ${facts.minContrast.value}:1 — فوق حد القراءة ٤٫٥:١.` });
  if (facts.minMargin && facts.minMargin.value > 0) works.push({ kind: 'works', text: `فيه هامش ${facts.minMargin.value}px على الأقل، فمفيش عنصر لازق في الحد.` });
  const problems = issues.slice(0, 3).map((i) => ({ kind: 'problem', text: `${i.title} — ${i.why}` }));
  const fixes = issues.slice(0, 3).map((i) => ({ kind: 'fix', text: i.fix }));
  // No computed issue is a real answer, and it has to say what it is: a statement about these
  // measurements, not a judgement of taste.
  const notes = issues.length === 0
    ? [{ kind: 'note', text: `مفيش مشكلة مقاسة في الـ${b.facts.length} قياس اللي اتقروا — ده حكم على القياس مش على الذوق.` }]
    : [];
  return { works, problems, fixes, notes };
}

export async function analyseDesign(store, { fetchImpl } = {}) {
  const b = brief(store);
  if (!b.ok) return { ok: false, reason: b.reason, facts: [] };
  const local = localVerdict(b);
  const res = await callAI(buildMessages(b), { cap: 'text', fetchImpl });
  if (!res.ok) {
    return { ok: true, source: 'local', facts: b.facts, issues: b.diagnosis.issues, ...local, provenance: '', why: res.why, tried: res.tried };
  }
  const { kept, dropped } = validateClaims(res.text, b.facts);
  const by = (k) => kept.filter((c) => c.kind === k).slice(0, 3).map((c) => ({ kind: k, text: c.text }));
  const works = by('works');
  const problems = by('problem');
  const fixes = by('fix');
  // A model answer that loses every checkable line is not a verdict; fall back to the numbers.
  const usable = problems.length + fixes.length > 0;
  return {
    ok: true,
    source: usable ? 'model' : 'local',
    facts: b.facts,
    issues: b.diagnosis.issues,
    works: works.length ? works : local.works,
    problems: usable ? problems : local.problems,
    fixes: usable ? fixes : local.fixes,
    notes: usable ? [] : local.notes,
    dropped,
    keptCount: kept.length,
    provenance: usable ? `${res.name} · ${res.model} · ${res.ms}ms` : '',
    why: usable ? '' : 'model-answer-unusable'
  };
}
