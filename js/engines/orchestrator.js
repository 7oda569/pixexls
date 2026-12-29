// Orchestrator (req. 81) — a plan of real steps, run in order, with each step's outcome reported.
// The steps are the capabilities that already exist and cost nothing: the on-device analyst, the
// rule-based prompt builder, the free image generator, and the review gate for anything that would
// change the design. No hidden model, no invented results: a step that fails says so and stops.
import { runAnalysis } from './analysis-runner.js';
import { buildPrompt as buildImagePrompt } from './prompt-engine.js';
import { generateImage, cooldownLeft } from './ai-engine.js';
import { suggestFixes } from './design-diagnosis.js';
import { diagnose } from './design-diagnosis.js';
import { can, deniedReason } from './ai-permissions.js';

export const AGENTS = [
  { id: 'analyst', ar: 'المحلّل (على الجهاز)', en: 'Analyst (on device)', cost: 'free' },
  { id: 'prompt', ar: 'باني البرومبت (قواعد)', en: 'Prompt builder (rules)', cost: 'free' },
  { id: 'image', ar: 'مولّد الصور (Pollinations)', en: 'Image generator (Pollinations)', cost: 'free' },
  { id: 'review', ar: 'بوابة المراجعة', en: 'Review gate', cost: 'free' }
];

export const GOALS = [
  {
    id: 'post',
    ar: 'بوست سوشيال كامل',
    en: 'A full social post',
    steps: ['analyse', 'prompt', 'image', 'suggest'],
    hint: { ar: 'يحلّل التصميم، يبني برومبت للصورة، يولّد صورة، ويقترح إصلاحات للمراجعة.', en: 'Analyses the design, builds an image prompt, generates one image, and proposes fixes for review.' }
  },
  {
    id: 'fix',
    ar: 'تنضيف التصميم',
    en: 'Clean the design up',
    steps: ['analyse', 'suggest'],
    hint: { ar: 'تحليل + اقتراحات إصلاحات جاهزة للمراجعة (من غير توليد صور).', en: 'Analysis plus fix proposals for review, with no image generation.' }
  },
  {
    id: 'visual',
    ar: 'صورة خلفية للتصميم',
    en: 'A background image',
    steps: ['analyse', 'prompt', 'image'],
    hint: { ar: 'بياخد ألوان التصميم وموضوعه ويحوّلهم لبرومبت، وبعدين صورة.', en: 'Reads the design colours and subject, turns them into a prompt, then an image.' }
  }
];

const STEP_LABELS = {
  analyse: { ar: 'تحليل التصميم', en: 'Analyse the design' },
  prompt: { ar: 'بناء البرومبت', en: 'Build the prompt' },
  image: { ar: 'توليد صورة', en: 'Generate an image' },
  suggest: { ar: 'اقتراح إصلاحات', en: 'Propose fixes' }
};

export function goalById(id) {
  return GOALS.find((g) => g.id === id) || GOALS[0];
}

export function plan(goalId, { lang = 'ar' } = {}) {
  const goal = goalById(goalId);
  return goal.steps.map((id, i) => ({
    index: i,
    id,
    label: STEP_LABELS[id][lang === 'ar' ? 'ar' : 'en'],
    agent: id === 'image' ? 'image' : id === 'prompt' ? 'prompt' : id === 'suggest' ? 'review' : 'analyst'
  }));
}

// Runs the plan in order. Every step returns its own honest outcome; the first failure stops the
// run so nobody is told "done" for work that never happened.
export async function run(goalId, ctx, { onStep = null, lang = 'ar', allowImage = true } = {}) {
  const steps = plan(goalId, { lang });
  const { store } = ctx;
  const results = [];
  let analysis = null;
  for (const step of steps) {
    onStep?.({ ...step, state: 'running' });
    let outcome;
    try {
      if (step.id === 'analyse') {
        if (!can('readDesign')) {
          outcome = { ok: false, note: deniedReason('readDesign', lang) };
          results.push({ ...step, ...outcome });
          onStep?.({ ...step, state: 'failed', outcome });
          break;
        }
        const out = await runAnalysis(store.doc, {});
        analysis = out.result || out;
        outcome = { ok: true, note: analysisNote(analysis, lang) };
      } else if (step.id === 'prompt') {
        const doc = store.doc;
        // The analysis result nests its palette differently across versions; read it defensively and
        // fall back to the design name, which is always there.
        const rawPalette = analysis?.palette ?? analysis?.colors?.colors ?? analysis?.colors?.palette ?? [];
        const palette = Array.isArray(rawPalette) ? rawPalette : [];
        const colours = palette.slice(0, 3).map((c) => (typeof c === 'string' ? c : c && (c.hex || c.value))).filter(Boolean);
        // The idea is the design's own name plus the colours the analyst found: the prompt builder
        // turns that into a structured prompt with the rules it already has (no model, no key).
        const idea = `${doc.name || ''} ${colours.join(' ')}`.trim();
        const built = buildImagePrompt(idea, { design: 'post', style: 'photo' });
        outcome = built && built.ok
          ? { ok: true, note: String(built.prompt).slice(0, 220), prompt: built.prompt, negative: built.negative, ratio: built.ratio }
          : { ok: false, note: lang === 'ar' ? 'مفيش برومبت اتكوّن — اسم التصميم فاضي ومفيش ألوان' : 'No prompt was built — the design has no name and no colours' };
      } else if (step.id === 'image') {
        if (!allowImage) { outcome = { ok: true, skipped: true, note: lang === 'ar' ? 'اتخطّى بقرارك' : 'Skipped by your choice' }; }
        else {
          const wait = cooldownLeft();
          if (wait > 0) {
            outcome = { ok: false, reason: 'rateLimited', note: lang === 'ar' ? `مولّد الصور مستني ${Math.ceil(wait / 1000)} ثانية` : `The image generator is cooling down for ${Math.ceil(wait / 1000)}s` };
          } else {
            const promptStep = results.find((r) => r.id === 'prompt') || {};
            const prompt = promptStep.prompt || buildImagePrompt(store.doc?.name || 'poster', {}).prompt || 'a clean poster';
            const img = await generateImage(prompt, { width: 1024, height: 1024, negative: promptStep.negative || '' });
            if (!img.ok) outcome = { ok: false, reason: img.reason, note: img.reason === 'permissionDenied' ? deniedReason('externalImage', lang) : (lang === 'ar' ? `التوليد فشل (${img.reason})` : `Generation failed (${img.reason})`) };
            else {
              store.addImageLayer(img.dataUrl, img.width, img.height, lang === 'ar' ? 'صورة من المنسّق' : 'Orchestrator image');
              outcome = { ok: true, note: lang === 'ar' ? `صورة ${img.width}×${img.height} اتضافت كطبقة — تقدر ترجعها بـUndo.` : `${img.width}×${img.height} image added as a layer — undoable.` };
            }
          }
        }
      } else if (step.id === 'suggest') {
        const fixes = suggestFixes({ doc: store.doc, analysis, diagnosis: diagnose({ doc: store.doc, analysis }) }).suggestions || [];
        if (!fixes.length) outcome = { ok: true, note: lang === 'ar' ? 'مفيش إصلاح مقترح — التصميم نضيف' : 'No fixes proposed — the design is clean' };
        else {
          const staged = store.stageSuggestion(fixes[0]);
          outcome = staged.ok
            ? { ok: true, note: lang === 'ar' ? `اقتراح «${fixes[0].title}» جاهز في بوابة المراجعة — التصميم لسه زي ما هو.` : `"${fixes[0].title}" is waiting in the review gate — the design is unchanged.`, staged: true }
            : { ok: false, note: lang === 'ar' ? 'مقدرتش أجهّز الاقتراح' : 'Could not stage the suggestion' };
        }
      }
    } catch (err) {
      outcome = { ok: false, note: String((err && err.message) || err).slice(0, 160) };
    }
    results.push({ ...step, ...outcome });
    onStep?.({ ...step, state: outcome.ok ? (outcome.skipped ? 'skipped' : 'done') : 'failed', outcome });
    if (!outcome.ok) break;
  }
  return { ok: results.every((r) => r.ok), results };
}

function analysisNote(analysis, lang) {
  if (!analysis) return lang === 'ar' ? 'التحليل خلص' : 'Analysis finished';
  const layers = analysis.stats?.layers ?? analysis.layerCount ?? null;
  const colours = (analysis.palette || []).length;
  return lang === 'ar'
    ? `اتحلل التصميم${layers !== null ? ` · ${layers} طبقة` : ''}${colours ? ` · ${colours} لون` : ''}`
    : `Design analysed${layers !== null ? ` · ${layers} layers` : ''}${colours ? ` · ${colours} colours` : ''}`;
}
