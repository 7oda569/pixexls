// The 14-step path — from opening a design to the final report, in order, with each step doing the
// real work and ticking only when that work actually happened. No step is a placeholder: pressing it
// runs the same engine the rest of the app runs.
import { getLang } from '../../core/i18n.js';
import { runAnalysis, reportText } from '../../engines/analysis-runner.js';
import { diagnose, suggestFixes } from '../../engines/design-diagnosis.js';
import { layoutReport } from '../../engines/layout-intelligence.js';
import { checkTypography, compareToReference, alignmentSuggestion } from '../../engines/assistant-engine.js';
import { colorStats, busyMap, negativeSpace } from '../../engines/design-analysis.js';

export function workflowSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  if (!store.workflow) store.workflow = { done: new Set(), notes: {} };
  const wf = store.workflow;
  const mark = (id, note) => { wf.done.add(id); if (note) wf.notes[id] = note; };

  const html = `
    <div class="group">
      <div class="row" style="align-items:baseline;gap:8px">
        <strong style="font-size:20px" id="wf-count">0/14</strong>
        <span class="small-note">${L('خطوة خلصت من مسار التحليل الكامل', 'steps done on the full analysis path')}</span>
      </div>
      <div style="height:6px;border-radius:3px;background:#2a2320;overflow:hidden;margin:4px 0 8px">
        <div id="wf-bar" style="height:100%;width:0%;background:#7c5cff"></div>
      </div>
      <p class="small-note">${L('كل خطوة بتعمل الشغل الحقيقي بتاعها — مفيش خطوة صورية. الخطوة بتتعلّم لما شغلها يتم فعلًا.', 'Every step runs its real work — none is decorative. A step ticks when its work actually happened.')}</p>
    </div>
    <div id="wf-steps"></div>`;

  const STEPS = [
    {
      id: 'open',
      ar: 'افتح أو ارفع التصميم', en: 'Open or import the design',
      run: () => {
        const layers = (store.doc && store.doc.layers || []).filter((l) => l.visible !== false);
        return layers.length ? { ok: true, note: L(`${layers.length} طبقة ظاهرة`, `${layers.length} visible layers`) } : { ok: false, note: L('مفيش محتوى — ارفع صورة أو ضيف طبقة', 'No content — import an image or add a layer') };
      },
      action: () => (handlers.openImport ? handlers.openImport() : null)
    },
    {
      id: 'analyse',
      ar: 'حلّل التصميم', en: 'Analyse the design',
      run: async () => {
        const res = await runAnalysis(store.doc, {});
        if (!res.ok) return { ok: false, note: L('مفيش تصميم', 'No design') };
        wf.analysis = res.result;
        wf.payload = res;
        return { ok: true, note: L(`اتحلّل في ${res.tookMs}ms${res.cached ? ' (كاش)' : ''}`, `analysed in ${res.tookMs}ms${res.cached ? ' (cached)' : ''}`) };
      }
    },
    {
      id: 'colours',
      ar: 'راجع الألوان', en: 'Review the colours',
      run: async () => {
        const r = wf.analysis || (await runAnalysis(store.doc, {})).result;
        if (!r || !r.colors) return { ok: false, note: L('محتاج تحليل الأول', 'Needs the analysis first') };
        return { ok: true, note: `${r.colors.colors.length} ${L('لون', 'colours')} · ${L('أعلى تباين', 'max contrast')} ${r.colors.contrast.max}:1` };
      }
    },
    {
      id: 'fonts',
      ar: 'افحص الخطوط', en: 'Check the fonts',
      run: () => {
        const t = checkTypography(store.doc);
        if (!t.ok) return { ok: false, note: L('مفيش مستند', 'No document') };
        if (t.empty) return { ok: false, note: L('مفيش نصوص', 'No text layers') };
        return { ok: true, note: `${t.families.length} ${L('خط', 'families')} · ${t.sizes.length} ${L('مقاس', 'sizes')} · ${t.issues.length} ${L('ملاحظة', 'findings')}` };
      }
    },
    {
      id: 'gaps',
      ar: 'راجع الفراغات', en: 'Review the empty space',
      run: async () => {
        const r = wf.analysis || (await runAnalysis(store.doc, {})).result;
        if (!r || !r.negative) return { ok: false, note: L('محتاج تحليل الأول', 'Needs the analysis first') };
        return { ok: true, note: `${L('تغطية الفراغ', 'empty coverage')} ${Math.round(r.negative.coverage * 100)}٪ · ${r.negative.regions.length} ${L('منطقة', 'regions')}` };
      }
    },
    {
      id: 'geometry',
      ar: 'راجع الهندسة', en: 'Review the geometry',
      run: async () => {
        const r = wf.analysis || (await runAnalysis(store.doc, {})).result;
        const g = r && r.geometry;
        if (!g) return { ok: false, note: L('محتاج تحليل الأول', 'Needs the analysis first') };
        return { ok: true, note: `${L('هوامش', 'margins')} ${Math.min(g.margins.left, g.margins.top, g.margins.right, g.margins.bottom)}px · ${L('توازن', 'balance')} ${g.balance.horizontal}/${g.balance.vertical}` };
      }
    },
    {
      id: 'layout',
      ar: 'ذكاء التخطيط', en: 'Layout intelligence',
      run: async () => {
        const r = wf.analysis || (await runAnalysis(store.doc, {})).result;
        const rep = layoutReport({ doc: store.doc, analysis: r, type: wf.type || 'poster', goal: wf.goal || 'attention' });
        if (!rep.ok) return { ok: false, note: L('محتاج تحليل الأول', 'Needs the analysis first') };
        wf.layout = rep;
        return { ok: true, note: `${rep.total}/100 ${L('على', 'on')} ${rep.measuredDimensions} ${L('بُعد', 'dimensions')}` };
      }
    },
    {
      id: 'diagnosis',
      ar: 'شخّص المشاكل', en: 'Diagnose the problems',
      run: async () => {
        const r = wf.analysis || (await runAnalysis(store.doc, {})).result;
        const d = diagnose({ doc: store.doc, analysis: r });
        wf.diagnosis = d;
        return { ok: true, note: `${d.issues.length} ${L('ملاحظة قابلة للقياس', 'measurable findings')}` };
      }
    },
    {
      id: 'suggestions',
      ar: 'اطلع على الاقتراحات', en: 'Get the suggestions',
      run: async () => {
        const r = wf.analysis || (await runAnalysis(store.doc, {})).result;
        const d = wf.diagnosis || diagnose({ doc: store.doc, analysis: r });
        const s = suggestFixes({ doc: store.doc, analysis: r, diagnosis: d }).suggestions;
        wf.suggestions = s;
        return { ok: s.length > 0, note: s.length ? `${s.length} ${L('اقتراح جاهز', 'suggestions ready')}` : L('مفيش اقتراحات للتصميم ده', 'No suggestions for this design') };
      }
    },
    {
      id: 'preview',
      ar: 'عاين التعديل', en: 'Preview the change',
      run: async () => {
        const r = wf.analysis || (await runAnalysis(store.doc, {})).result;
        const s = (wf.suggestions && wf.suggestions.length) ? wf.suggestions : suggestFixes({ doc: store.doc, analysis: r, diagnosis: diagnose({ doc: store.doc, analysis: r }) }).suggestions;
        if (!s.length) return { ok: false, note: L('مفيش اقتراح نعاينه', 'Nothing to preview') };
        const staged = store.stageSuggestion(s[0]);
        if (!staged.ok) return { ok: false, note: L('مقدرتش أجهّز التعديل', 'Could not stage it') };
        return { ok: true, note: `${s[0].title} — ${staged.count} ${L('تغيير مرحّل', 'staged changes')} ${L('(المستند زي ما هو)', '(design unchanged)')}` };
      }
    },
    {
      id: 'apply',
      ar: 'طبّق أو الغِ', en: 'Apply or cancel',
      run: () => {
        if (!store.hasStagedEdits) return { ok: false, note: L('مفيش تعديل مرحّل — اعمل معاينة الأول', 'Nothing staged — preview first') };
        store.bus.emit('sheet:open', 'review');
        const out = store.applyStagedEdits();
        return { ok: out.ok, note: out.ok ? L(`اتطبّق «${out.label}» على ${out.applied} طبقة — خطوة واحدة والـUndo شغال`, `Applied "${out.label}" to ${out.applied} layer(s) — one step, undoable`) : L('مفيش حاجة اتطبّقت', 'Nothing applied') };
      }
    },
    {
      id: 'reference',
      ar: 'قارن بالمرجع', en: 'Compare with the reference',
      run: async () => {
        const ref = store.doc && store.doc.reference;
        if (!ref) return { ok: false, note: L('مفيش صورة مرجع — ضيفها من لوحة المساعد', 'No reference — attach one in the assistant panel') };
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = ref.src; });
        const scale = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const image = ctx.getImageData(0, 0, c.width, c.height);
        const refAnalysis = { width: img.naturalWidth, height: img.naturalHeight, colors: colorStats(image), negative: negativeSpace(busyMap(image)) };
        const r = wf.analysis || (await runAnalysis(store.doc, {})).result;
        const cmp = compareToReference({ doc: store.doc, analysis: r, reference: ref, refAnalysis });
        if (!cmp.ok) return { ok: false, note: L('مقدرتش أقرا المرجع', 'Could not read the reference') };
        wf.compare = cmp;
        return { ok: true, note: `${cmp.score}/100 · ${L('ألوان مشتركة', 'shared colours')} ${cmp.palette.shared}/${cmp.palette.mine}` };
      }
    },
    {
      id: 'smartLayers',
      ar: 'اكشف الطبقات', en: 'Detect the layers',
      run: async () => {
        const det = await store.detectSmartLayers({});
        if (!det.ok) return { ok: false, note: L('مفيش حاجة تتكشف', 'Nothing to detect') };
        wf.detection = det;
        return { ok: true, note: `${det.seg.elements.length} ${L('عنصر مكتشف', 'elements found')} ${L('— تقريبية، من لوحة الطبقات الذكية', '— approximate, from the smart layers panel')}` };
      }
    },
    {
      id: 'report',
      ar: 'نزّل التقرير النهائي', en: 'Download the final report',
      run: async () => {
        const payload = wf.payload || await runAnalysis(store.doc, {});
        if (!payload || !payload.result) return { ok: false, note: L('محتاج تحليل الأول', 'Needs the analysis first') };
        const text = reportText(payload.result, store.doc, payload);
        const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `pixexls-report-${Date.now()}.md`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        return { ok: true, note: L(`${text.length} حرف اتكتبوا في ملف .md`, `${text.length} characters written to a .md file`) };
      }
    }
  ];

  const bind = (root) => {
    const list = root.querySelector('#wf-steps');
    const count = root.querySelector('#wf-count');
    const bar = root.querySelector('#wf-bar');

    const paint = () => {
      const doneCount = STEPS.filter((s) => wf.done.has(s.id)).length;
      count.textContent = `${doneCount}/14`;
      bar.style.width = `${Math.round((doneCount / 14) * 100)}%`;
      list.innerHTML = STEPS.map((s, i) => {
        const done = wf.done.has(s.id);
        const note = wf.notes[s.id] || '';
        return `<div style="margin:6px 0;border:1px solid ${done ? '#2b6b5e' : '#332c26'};border-radius:10px;padding:8px">
          <div class="row wrap" style="gap:6px;align-items:center">
            <span style="min-width:22px;text-align:center">${done ? '✓' : i + 1}</span>
            <strong style="flex:1;min-width:120px">${ar ? s.ar : s.en}</strong>
            <button class="btn" data-step="${s.id}">${done ? L('تاني', 'Again') : L('نفّذ', 'Run')}</button>
          </div>
          ${note ? `<div class="small-note">${note}</div>` : ''}
        </div>`;
      }).join('');
      list.querySelectorAll('[data-step]').forEach((btn) => btn.addEventListener('click', async () => {
        const step = STEPS.find((s) => s.id === btn.dataset.step);
        btn.disabled = true;
        btn.textContent = L('بيشتغل…', 'working…');
        try {
          if (step.action) step.action();
          const out = await step.run();
          if (out && out.ok) mark(step.id, out.note);
          else { wf.notes[step.id] = (out && out.note) || L('ماحصلش', 'did not run'); wf.done.delete(step.id); }
        } catch (err) {
          wf.notes[step.id] = String(err && err.message || err).slice(0, 120);
          wf.done.delete(step.id);
        }
        paint();
      }));
    };
    paint();
  };

  return { title: L('مسار التحليل — ١٤ خطوة', 'Analysis path — 14 steps'), html, bind };
}
