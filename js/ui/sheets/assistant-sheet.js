// Assistant — type an Arabic command, get a measured answer. No model, no key: each command runs a
// real check on the design, and a command we cannot answer says so and lists what we can do.
import { getLang } from '../../core/i18n.js';
import { runAnalysis } from '../../engines/analysis-runner.js';
import { diagnose } from '../../engines/design-diagnosis.js';
import { colorStats, busyMap, negativeSpace } from '../../engines/design-analysis.js';
import { parseCommand, QUICK_COMMANDS, checkTypography, compareToReference, alignmentSuggestion } from '../../engines/assistant-engine.js';
import { generateText } from '../../engines/text-provider.js';
import { buildPrompt, cleanResult } from '../../engines/text-tasks.js';

export function assistantSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);

  const html = `
    <div class="group">
      <div class="row wrap" style="gap:6px">
        <input id="as-input" class="input" style="flex:1;min-width:160px" placeholder="${L('اكتب أمر… مثال: حلل التصميم', 'Type a command… e.g. analyse the design')}">
        <button class="btn primary" id="as-run">${L('نفّذ', 'Run')}</button>
      </div>
      <div class="row wrap" id="as-quick" style="gap:4px;margin-top:6px"></div>
      <p class="small-note">${L('مساعد التحليل مش موديل ذكاء اصطناعي: بيفهم أوامر عربية محددة وبيجاوب بأرقام مقاسة من التصميم نفسه (ألوان، فراغات، خطوط، محاذاة) — مش تخمين، ومفيش موديل ومفيش مفتاح. الأمر اللي مش قادر عليه بيقولك إنه مش قادر بدل ما يخترع رد.', 'This is a design analyst, not an AI model: it understands a fixed set of Arabic commands and answers with numbers measured from the design itself (colour, empty space, typography, alignment) — measurements, not guesses, with no model and no key. A command it cannot do says so instead of inventing an answer.')}</p>
    </div>
    <div class="group" id="as-out-group" hidden>
      <h3 id="as-title">${L('النتيجة', 'Result')}</h3>
      <div id="as-out" class="small-note" style="white-space:pre-wrap"></div>
      <div id="as-actions" class="row wrap" style="gap:6px;margin-top:6px"></div>
    </div>
    <div class="group" id="as-ref-group" hidden>
      <h3>${L('صورة مرجع', 'Reference image')}</h3>
      <p class="small-note">${L('المرجع بيتحفظ مع المشروع ومابيتحطش على التصميم — المقارنة بتقراه بس.', 'The reference is saved with the project and never placed on the design — comparison only reads it.')}</p>
      <input type="file" id="as-ref-file" accept="image/*">
      <div id="as-ref-state" class="small-note"></div>
    </div>`;

  const bind = (root) => {
    const outGroup = root.querySelector('#as-out-group');
    const out = root.querySelector('#as-out');
    const title = root.querySelector('#as-title');
    const actions = root.querySelector('#as-actions');
    const input = root.querySelector('#as-input');
    const refGroup = root.querySelector('#as-ref-group');
    const refState = root.querySelector('#as-ref-state');

    const say = (heading, lines, buttons = []) => {
      outGroup.hidden = false;
      title.textContent = heading;
      out.textContent = lines.filter(Boolean).join('\n');
      actions.innerHTML = '';
      for (const b of buttons) {
        const btn = document.createElement('button');
        btn.className = b.primary ? 'btn primary' : 'btn';
        btn.textContent = b.label;
        btn.addEventListener('click', b.run);
        actions.appendChild(btn);
      }
    };

    const openAnalysis = () => { if (handlers.openSheet) handlers.openSheet('analysis'); };

    const paintRefState = () => {
      const ref = store.doc && store.doc.reference;
      refState.textContent = ref
        ? L(`فيه مرجع: ${ref.name} · ${ref.w}×${ref.h}`, `Reference attached: ${ref.name} · ${ref.w}×${ref.h}`)
        : L('مفيش مرجع متسجّل.', 'No reference attached.');
    };

    const analyseRef = async (src) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
      const scale = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * scale));
      c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const image = ctx.getImageData(0, 0, c.width, c.height);
      const map = busyMap(image);
      return { width: img.naturalWidth, height: img.naturalHeight, colors: colorStats(image), negative: negativeSpace(map) };
    };

    const runCommand = async (text) => {
      const cmd = parseCommand(text);
      if (cmd.id === 'unknown' || cmd.id === 'empty') {
        say(L('مش فاهم الأمر ده', 'I do not know that command'), [
          L('اللي بفهمه دلوقتي:', 'What I understand right now:'),
          ...QUICK_COMMANDS.map((c) => `• ${ar ? c.ar : c.en}`),
          L('مفيش تخمين: الأمر اللي برّه القايمة دي مابيتنفذش.', 'No guessing: anything outside this list is not run.')
        ]);
        return;
      }
      if (cmd.id === 'help') {
        say(L('الأوامر المتاحة', 'Available commands'), QUICK_COMMANDS.map((c) => `• ${ar ? c.ar : c.en}`));
        return;
      }
      if (cmd.id === 'layers') {
        const layers = store.doc.layers || [];
        const by = layers.reduce((acc, l) => { acc[l.type] = (acc[l.type] || 0) + 1; return acc; }, {});
        say(L('الطبقات', 'Layers'), [
          `${L('الإجمالي', 'Total')}: ${layers.length} — ${Object.entries(by).map(([k, v]) => `${k}: ${v}`).join(' · ')}`,
          ...layers.slice(0, 8).map((l, i) => `${i + 1}. ${l.name} — ${Math.round(l.w)}×${Math.round(l.h)} @ ${Math.round(l.x)},${Math.round(l.y)}${l.visible === false ? L(' (مخفية)', ' (hidden)') : ''}`)
        ]);
        return;
      }

      const res = await runAnalysis(store.doc, {});
      if (!res.ok) { say(L('مفيش تصميم', 'No design'), [L('مفيش تصميم أشتغل عليه.', 'There is no design to work on.')]); return; }
      const r = res.result;

      if (cmd.id === 'analyse') {
        const diag = diagnose({ doc: store.doc, analysis: r });
        const g = r.geometry;
        say(L('تحليل التصميم', 'Design analysis'), [
          `${L('المقاس', 'Size')}: ${g.size.width}×${g.size.height} (${g.size.orientation}) · ${L('طبقات', 'layers')}: ${g.counts.layers}`,
          `${L('الألوان', 'Colours')}: ${r.colors ? r.colors.colors.length : 0} · ${L('أعلى تباين', 'max contrast')} ${r.colors ? r.colors.contrast.max : '-'}:1`,
          `${L('الهوامش', 'Margins')}: ${g.margins.left}/${g.margins.top}/${g.margins.right}/${g.margins.bottom}`,
          `${L('الفراغات الكبيرة', 'Large gaps')}: ${r.negative ? r.negative.regions.length : 0}`,
          `${L('التشخيص', 'Diagnosis')}: ${diag.issues.length} ${L('ملاحظة قابلة للقياس', 'measurable findings')}`,
          ...diag.issues.slice(0, 3).map((i) => `• ${i.title} — ${i.why}`)
        ], [{ label: L('افتح لوحة التحليل', 'Open the analysis panel'), run: openAnalysis, primary: true }]);
        return;
      }

      if (cmd.id === 'gaps') {
        const neg = r.negative;
        if (!neg) { say(L('الفراغات', 'Empty space'), [L('مش قادر أقرا بكسلات التصميم دلوقتي.', 'Could not read the design pixels right now.')]); return; }
        say(L('الفراغات', 'Empty space'), [
          `${L('تغطية الفراغ', 'Empty coverage')}: ${Math.round(neg.coverage * 100)}٪ · ${L('عدد المناطق', 'regions')}: ${neg.regions.length}`,
          ...neg.regions.slice(0, 6).map((x) => `• ${x.id}: ${x.w}×${x.h} @ ${x.x},${x.y} — ${x.area}px² · ${x.shape}`),
          L('الفراغ مش عيب — دي قراءة للتكوين.', 'Empty space is not a fault — this reads the composition.')
        ], [{ label: L('افتح خريطة الفراغات', 'Open the gap map'), run: openAnalysis }]);
        return;
      }

      if (cmd.id === 'typography') {
        const t = checkTypography(store.doc);
        if (t.empty) { say(L('الخطوط', 'Fonts'), [t.verdict]); return; }
        say(L('فحص الخطوط', 'Font check'), [
          t.verdict,
          `${L('الخطوط', 'Families')}: ${t.families.map((f) => `${f.name} (${f.count})`).join(' · ')}`,
          `${L('المقاسات', 'Sizes')}: ${t.sizes.join(' · ')}`,
          ...t.issues.map((i) => `• ${i.text}`)
        ]);
        return;
      }

      if (cmd.id === 'align') {
        const sug = alignmentSuggestion(store.doc);
        if (!sug) {
          say(L('المحاذاة', 'Alignment'), [L('مفيش عمود مشترك يتظبط عليه، أو كل الطبقات محاذية فعلًا.', 'No shared column to align to, or every layer is already aligned.')]);
          return;
        }
        store.stageSuggestion(sug);
        // The review level the person set decides: "risky only" lets a plain move through and still
        // stops anything that replaces an image or hides a layer.
        const { needsReview } = await import('../../engines/approvals.js');
        const gate = needsReview(sug);
        if (!gate.review) {
          const done = store.applyStagedEdits();
          say(L('اتطبّق على طول', 'Applied straight away'), [
            sug.why,
            done.ok ? L(`${done.applied} طبقة اتظبطت — خطوة واحدة والـUndo شغال. (المستوى عندك: راجع الخطير بس.)`, `${done.applied} layer(s) aligned — one step, undoable. (Your level: risky only.)`) : L('مفيش حاجة اتطبّقت.', 'Nothing was applied.')
          ]);
          return;
        }
        // Straight to the review panel: a proposal the person never sees is the same as no gate.
        store.bus.emit('sheet:open', 'review');
        say(L('تعديل محاذاة جاهز — محتاج موافقتك', 'Alignment change staged — needs your approval'), [
          sug.why,
          ...sug.changes.slice(0, 6).map((c) => `• ${(store.doc.layers.find((l) => l.id === c.layerId) || {}).name}: x ${c.before.x} → ${c.after.x}`),
          L('مفيش حاجة اتغيّرت لسه.', 'Nothing has changed yet.')
        ], [
          // The review panel is where a proposal is read row by row; the assistant only stages it.
          { label: L('راجع الاقتراح', 'Review it'), primary: true, run: () => { store.bus.emit('sheet:open', 'review'); } },
          { label: L('إلغاء', 'Cancel'), run: () => { store.clearStagedEdits(); say(L('اتلغى', 'Cancelled'), [L('المستند زي ما هو.', 'The design is unchanged.')]); } }
        ]);
        return;
      }

      if (cmd.id === 'write') {
        const layer = (store.doc.layers || []).find((l) => l.id === store.doc.activeLayerId && l.type === 'text');
        const prompt = buildPrompt('adCopy', { text: layer ? String(layer.text || '') : '', doc: store.doc });
        const res = await generateText('adCopy', prompt);
        if (!res.ok) {
          say(L('اكتب نص إعلاني', 'Write ad copy'), [
            res.reason === 'waitingKey'
              ? L('مستني المفتاح — سجّل مفتاح Gemini أو Groq في الإعدادات وأرجع للأمر ده.', 'Waiting for the key — save a Gemini or Groq key in Settings, then come back.')
              : res.reason === 'deviceNotRegistered'
                ? L('الجهاز مش مسجّل عند الوسيط — فعّل الإشعارات من الإعدادات الأول.', 'This device is not registered with the proxy — enable notifications in Settings first.')
                : L(`مش نافع: ${res.reason}`, `could not: ${res.reason}`)
          ], [{ label: L('افتح الإعدادات', 'Open settings'), run: () => handlers.openSheet && handlers.openSheet('settingsIO') }]);
          return;
        }
        const text = cleanResult(res.text);
        say(L('نص إعلاني جاهز', 'Ad copy ready'), [text, '', `${L('من', 'from')} ${res.provider} · ${res.ms}ms`], layer ? [{
          label: L(`حطّه في «${layer.name}»`, `Put it in “${layer.name}”`),
          primary: true,
          run: () => {
            const staged = store.stageSuggestion({ id: 'ai-adcopy', kind: 'text', title: L('نص إعلاني من المساعد', 'Ad copy from the assistant'), why: L('بيستبدل نص الطبقة', 'Replaces the layer text'), confidence: 0.6, changes: [{ layerId: layer.id, before: { text: layer.text }, after: { text } }] });
            // Staged, not applied: the person sees the exact before/after in the review panel and
            // decides row by row. Nothing is written to the design here.
            if (!staged.ok) { say(L('مقدرتش أجهّز الاقتراح', 'Could not stage it'), [L('مفيش حاجة اتغيّرت.', 'Nothing changed.')]); return; }
            say(L('الاقتراح مستني موافقتك', 'Waiting for your approval'), [L('فتحت «مراجعة الاقتراحات» — راجع النص ودوس «طبّق المحدد». التصميم لسه زي ما هو.', 'The review panel is open — check the text and press "Apply selected". The design is unchanged.')]);
            store.bus.emit('sheet:open', 'review');
          }
        }] : []);
        return;
      }

      if (cmd.id === 'reference') {
        refGroup.hidden = false;
        paintRefState();
        const ref = store.doc.reference;
        if (!ref) {
          say(L('قارن بالمرجع', 'Compare with the reference'), [
            L('محتاج صورة مرجع الأول — اختارها من تحت وهتتحفظ مع المشروع.', 'Needs a reference image first — pick one below and it saves with the project.'),
            L('المقارنة بتقيس: النسبة · تشابه لوحة الألوان · كثافة المحتوى · التباين. مش تقليد.', 'The comparison measures: aspect ratio · palette overlap · content density · contrast. Not imitation.')
          ]);
          return;
        }
        const refAnalysis = await analyseRef(ref.src);
        const cmp = compareToReference({ doc: store.doc, analysis: r, reference: ref, refAnalysis });
        if (!cmp.ok) { say(L('قارن بالمرجع', 'Compare with the reference'), [L('مقدرتش أقرا المرجع.', 'Could not read the reference.')]); return; }
        say(`${L('مقارنة بالمرجع', 'Reference comparison')} — ${cmp.score}/100`, [...cmp.notes, cmp.honest]);
        return;
      }
    };

    root.querySelector('#as-quick').innerHTML = QUICK_COMMANDS.map((c) => `<button class="chip" data-cmd="${c.id}">${ar ? c.ar : c.en}</button>`).join('');
    root.querySelectorAll('[data-cmd]').forEach((b) => b.addEventListener('click', () => {
      const c = QUICK_COMMANDS.find((x) => x.id === b.dataset.cmd);
      input.value = ar ? c.ar : c.en;
      runCommand(input.value);
    }));
    root.querySelector('#as-run').addEventListener('click', () => runCommand(input.value));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') runCommand(input.value); });

    root.querySelector('#as-ref-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const src = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(file); });
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
      if (store.setReference) store.setReference({ src, name: file.name, w: img.naturalWidth, h: img.naturalHeight });
      paintRefState();
      runCommand(L('قارن بالمرجع', 'compare with the reference'));
    });
    paintRefState();
  };

  return { title: L('مساعد التحليل', 'Design analyst'), html, bind };
}
