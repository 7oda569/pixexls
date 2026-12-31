// Information Details — what the design actually is, measured. Read-only: nothing here edits the
// document, and every section says where its numbers came from.
import { getLang } from '../../core/i18n.js';
import { runAnalysis, gapMapDataUrl, reportText } from '../../engines/analysis-runner.js';
import { diagnose, suggestFixes, previewSuggestion, applySuggestion } from '../../engines/design-diagnosis.js';
import { layoutReport, DESIGN_TYPES, GOALS } from '../../engines/layout-intelligence.js';
import { textAiHtml, bindTextAi } from '../text-ai-block.js';

export function analysisSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const html = `
    <div class="group">
      <div class="row wrap">
        <button class="btn primary" id="an-run">${L('حلّل التصميم', 'Analyse the design')}</button>
        <button class="btn" id="an-export">${L('نزّل التقرير', 'Download the report')}</button>
      </div>
      <p class="small-note" id="an-status">${L('التحليل بيتم جوه المتصفح على بكسلات التصميم وهندسة طبقاته — مفيش رفع لأي خدمة، ومفيش مفتاح.', 'The analysis runs in this browser over the design pixels and layer geometry — nothing is uploaded and no key is used.')}</p>
    </div>
    <div class="group" id="an-overview-group" hidden>
      <h3>${L('نظرة عامة', 'Overview')}</h3>
      <div id="an-overview" class="small-note" style="white-space:pre-wrap"></div>
    </div>
    <div class="group" id="an-colors-group" hidden>
      <h3>${L('الألوان', 'Colours')}</h3>
      <div id="an-colors"></div>
    </div>
    <div class="group" id="an-light-group" hidden>
      <h3>${L('الإضاءة والمزاج', 'Light and mood')}</h3>
      <div id="an-light"></div>
    </div>
    <div class="group" id="an-geo-group" hidden>
      <h3>${L('الهندسة', 'Geometry')}</h3>
      <div id="an-geo" class="small-note" style="white-space:pre-wrap"></div>
    </div>
    <div class="group" id="an-gaps-group" hidden>
      <h3>${L('الفراغات', 'Negative spaces')}</h3>
      <p class="small-note">${L('الفراغ جزء من التكوين مش خطأ — الأرقام دي وصف، والقرار لمحمود.', 'Empty space is part of a composition, not a fault — these numbers describe, they do not judge.')}</p>
      <div id="an-gaps"></div>
      <div id="an-map" style="margin-top:8px"></div>
    </div>
    <div class="group" id="an-layout-group" hidden>
      <h3>${L('ذكاء التخطيط', 'Layout intelligence')}</h3>
      <p class="small-note">${L('١٣ بُعد مقاس، وأوزانها بتتغيّر حسب نوع التصميم وهدفه — اللوجو مش زي البروشور. الأرقام قياس مش حكم.', 'Thirteen measured dimensions whose weights follow the design type and goal — a logo is not a brochure. Numbers, not a verdict.')}</p>
      <div class="row wrap" id="an-type" style="gap:4px"></div>
      <div class="row wrap" id="an-goal" style="gap:4px;margin-top:4px"></div>
      <div id="an-score" style="margin:8px 0"></div>
      <div id="an-dims"></div>
      <div id="an-priorities" style="margin-top:8px"></div>
    </div>
    ${textAiHtml({ ar, tasks: ['describe', 'adCopy'] })}
    <div class="group" id="an-diag-group" hidden>
      <h3>${L('التشخيص', 'Diagnosis')}</h3>
      <p class="small-note">${L('كل بند قياس برقم وثقة — مش حكم على ذوقك. التصميم المختلف مش غلط.', 'Every line is a measurement with a confidence, not a verdict on taste. A different design is not a wrong one.')}</p>
      <div id="an-diag"></div>
    </div>
    <div class="group" id="an-fix-group" hidden>
      <h3>${L('اقتراحات', 'Suggestions')}</h3>
      <p class="small-note">${L('كل اقتراح بيعرض قبل/بعد، ومفيش حاجة بتتغيّر غير لما تدوس «طبّق» — وبعدها تقدر تعمل Undo.', 'Each suggestion shows before/after; nothing changes until you press Apply — and it stays undoable.')}</p>
      <div id="an-fixes"></div>
      <div id="an-staged" hidden style="margin-top:8px;border:1px solid #7c5cff;border-radius:10px;padding:8px"></div>
    </div>`;

  const bind = (root) => {
    const status = root.querySelector('#an-status');
    const show = (id, on) => { const el = root.querySelector(id); if (el) el.hidden = !on; };
    let last = null;

    const paint = (payload) => {
      last = payload;
      const r = payload.result;
      const g = r.geometry;
      show('#an-overview-group', true);
      show('#an-colors-group', !!r.colors);
      show('#an-geo-group', !!g);
      show('#an-gaps-group', !!r.negative);

      const overview = root.querySelector('#an-overview');
      if (overview) {
        overview.textContent = [
          `${L('المقاس', 'Size')}: ${g.size.width}×${g.size.height} · ${g.size.ratio} · ${g.size.orientation}`,
          `${L('الطبقات', 'Layers')}: ${g.counts.layers} (${L('نصوص', 'text')} ${g.counts.texts} · ${L('أشكال', 'shapes')} ${g.counts.shapes} · ${L('صور', 'images')} ${g.counts.images} · ${L('مسارات', 'paths')} ${g.counts.paths})`,
          `${L('البكسلات المحللة', 'Pixels analysed')}: ${payload.pixels ? `${payload.pixels.width}×${payload.pixels.height} (${Math.round(payload.pixels.scale * 100)}%)` : L('مش متاحة', 'not available')}`,
          `${L('الزمن', 'Time')}: ${payload.tookMs}ms (${L('رسم', 'render')} ${payload.renderMs}ms)${payload.cached ? L(' · من الكاش', ' · cached') : ''}`
        ].join('\n');
      }

      const colors = root.querySelector('#an-colors');
      if (colors && r.colors) {
        colors.innerHTML = r.colors.colors.map((c) => `
          <div class="row" style="align-items:center;gap:8px;margin:4px 0">
            <span style="width:22px;height:22px;border-radius:6px;border:1px solid #332c26;background:${c.hex}"></span>
            <span style="direction:ltr;font-family:monospace">${c.hex}</span>
            <span class="small-note">${(c.share * 100).toFixed(1)}% · HSL ${c.hsl.h}° ${c.hsl.s}% ${c.hsl.l}% · CMYK ${c.cmyk.c}/${c.cmyk.m}/${c.cmyk.y}/${c.cmyk.k}</span>
          </div>`).join('') + `<p class="small-note">${L('تباين مع الخلفية', 'Contrast against the background')}: ${r.colors.contrast.max}:1 ${L('أقصى', 'max')} · ${r.colors.contrast.min}:1 ${L('أقل', 'min')}${r.colors.lowContrast ? L(' — فيه لون قريب من الخلفية', ' — one colour sits close to the background') : ''}</p>`;
      }

      const geo = root.querySelector('#an-geo');
      if (geo && g) {
        geo.textContent = [
          `${L('الهوامش (من عناصر المحتوى)', 'Margins (content layers)')}: ${L('يسار', 'left')} ${g.margins.left} · ${L('أعلى', 'top')} ${g.margins.top} · ${L('يمين', 'right')} ${g.margins.right} · ${L('أسفل', 'bottom')} ${g.margins.bottom}`,
          `${L('عناصر المحتوى', 'Content layers')}: ${g.contentLayers}${g.backgroundLayers.length ? ` · ${L('طبقة خلفية مستثناة', 'background layer excluded')}: ${g.backgroundLayers.length}` : ''}`,
          `${L('التوازن', 'Balance')}: ${L('أفقي', 'horizontal')} ${g.balance.horizontal} · ${L('رأسي', 'vertical')} ${g.balance.vertical} (${L('٠ = في النص', '0 = centred')})`,
          `${L('محاذاة مكتشفة', 'Detected alignment')}: ${L('يسار', 'left')} ${g.alignments.left.length} · ${L('وسط', 'centre')} ${g.alignments.centreX.length} · ${L('يمين', 'right')} ${g.alignments.right.length} · ${L('أعلى', 'top')} ${g.alignments.top.length}`,
          `${L('نقاط على التثليث', 'Anchors on the thirds')}: ${g.grid.thirdsHits} · ${L('على النسبة الذهبية', 'on the golden ratio')}: ${g.grid.goldenHits}`,
          g.gaps.length ? `${L('مسافات أفقية', 'Horizontal gaps')}: ${g.gaps.map((x) => `${x.gap}px`).join(' · ')}` : L('مفيش مسافات أفقية متداخلة', 'No horizontal gaps to report')
        ].join('\n');
      }

      // Lighting (req. 3): numbers first — mean luminance, range, shadow/highlight share, warm vs cool.
      const light = r.lighting;
      if (light) {
        const group = root.querySelector('#an-light-group');
        if (group) group.hidden = false;
        const verdictText = {
          dark: L('التصميم غامق — التفاصيل في الظل ممكن تضيع على شاشة في نور الشمس.', 'The design is dark — shadow detail can disappear in daylight.'),
          bright: L('التصميم فاتح جدًا — النص الفاتح فوقاه ممكن يبان باهت.', 'The design is very bright — light text on top can look washed out.'),
          harsh: L('فرق الإضاءة واسع — أفتح وأغمق حاجة بعيدين جدًا عن بعض.', 'The range is wide — the lightest and darkest parts are far apart.'),
          flat: L('الإضاءة مسطّحة — مفيش تباين بين الفاتح والغامق، الشكل ممكن يبان باهت.', 'The lighting is flat — little contrast between light and dark, so shapes can look dull.'),
          balanced: L('الإضاءة متوازنة — فيه فاتح وغامق ووسط.', 'The light is balanced — there are light, dark and mid tones.')
        }[light.verdict] || '';
        root.querySelector('#an-light').innerHTML = `
          <div class="small-note" style="white-space:pre-wrap">${[
            `${L('متوسط الإضاءة', 'Mean luminance')}: ${light.mean}/255 · ${L('الانحراف', 'deviation')}: ${light.deviation} · ${L('المدى الحقيقي', 'range')}: ${light.range}`,
            `${L('ظل', 'shadow')}: ${light.shadow}٪ · ${L('نص فاتح', 'highlight')}: ${light.highlight}٪ · ${L('وسط', 'mid')}: ${light.mid}٪`,
            `${L('التشبّع', 'Saturation')}: ${light.saturation}٪ · ${L('دافي', 'warm')}: ${light.warm}٪ · ${L('بارد', 'cool')}: ${light.cool}٪ · ${L('محايد', 'neutral')}: ${light.neutral}٪ (${L('من كل البكسلات', 'of all pixels')})`,
            verdictText
          ].join('\n')}</div>`;
      }

      const paintLayout = () => {
        const group = root.querySelector('#an-layout-group');
        if (!group) return;
        show('#an-layout-group', true);
        const type = root.dataset.layoutType || 'poster';
        const goal = root.dataset.layoutGoal || 'attention';
        const rep = layoutReport({ doc: store.doc, analysis: r, type, goal });
        const typeRow = root.querySelector('#an-type');
        const goalRow = root.querySelector('#an-goal');
        if (typeRow) {
          typeRow.innerHTML = DESIGN_TYPES.map((t) => `<button class="chip ${t.id === type ? 'on' : ''}" data-type="${t.id}">${ar ? t.ar : t.en}</button>`).join('');
          typeRow.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => {
            root.dataset.layoutType = b.dataset.type;
            paintLayout();
          }));
        }
        if (goalRow) {
          goalRow.innerHTML = GOALS.map((t) => `<button class="chip ${t.id === goal ? 'on' : ''}" data-goal="${t.id}">${ar ? t.ar : t.en}</button>`).join('');
          goalRow.querySelectorAll('[data-goal]').forEach((b) => b.addEventListener('click', () => {
            root.dataset.layoutGoal = b.dataset.goal;
            paintLayout();
          }));
        }
        if (!rep.ok) return;
        root.querySelector('#an-score').innerHTML = `
          <div class="row" style="align-items:baseline;gap:8px">
            <strong style="font-size:22px">${rep.total}</strong>
            <span class="small-note">/100 · ${L('مقاس على', 'measured on')} ${rep.measuredDimensions} ${L('بُعد', 'dimensions')}${rep.unmeasured.length ? ` · ${L('مش مقاس', 'not measurable')}: ${rep.unmeasured.length}` : ''}</span>
          </div>
          <div style="height:6px;border-radius:3px;background:#2a2320;overflow:hidden;margin-top:4px">
            <div style="height:100%;width:${rep.total}%;background:${rep.total >= 70 ? '#22c1a5' : rep.total >= 45 ? '#f4a33b' : '#ef5da8'}"></div>
          </div>`;
        root.querySelector('#an-dims').innerHTML = rep.dimensions.map((d) => `
          <div style="margin:6px 0">
            <div class="row" style="gap:6px;align-items:baseline">
              <span style="flex:1">${d.name}</span>
              <span class="small-note">${L('وزن', 'weight')} ${Math.round(d.weight * 100)}٪</span>
              <strong style="min-width:28px;text-align:center">${d.score === null ? '—' : d.score}</strong>
            </div>
            <div style="height:4px;border-radius:2px;background:#2a2320;overflow:hidden">
              <div style="height:100%;width:${d.score === null ? 0 : d.score}%;background:${d.score === null ? 'transparent' : d.score >= 70 ? '#22c1a5' : d.score >= 45 ? '#f4a33b' : '#ef5da8'}"></div>
            </div>
            <div class="small-note">${d.note}</div>
          </div>`).join('');
        root.querySelector('#an-priorities').innerHTML = rep.priorities.length
          ? `<div class="small-note" style="margin-bottom:4px">${L('أول ٣ أولويات بالنوع ده:', 'Top 3 priorities for this type:')}</div>` +
            rep.priorities.map((d, i) => `<div class="small-note">${i + 1}. <b>${d.name}</b> — ${L('الدرجة', 'score')} ${d.score} ${L('والوزن', 'weight')} ${Math.round(d.weight * 100)}٪: ${d.note}</div>`).join('')
          : '';
        root.dataset.layoutReady = '1';
      };
      paintLayout();

      const diag = diagnose({ doc: store.doc, analysis: r });
      const fixes = suggestFixes({ doc: store.doc, analysis: r, diagnosis: diag }).suggestions;
      show('#an-diag-group', true);
      show('#an-fix-group', fixes.length > 0);
      const diagEl = root.querySelector('#an-diag');
      if (diagEl) {
        diagEl.innerHTML = diag.issues.length
          ? diag.issues.map((i) => `
            <div class="row wrap" style="gap:6px;align-items:flex-start;margin:6px 0">
              <span class="chip ${i.severity >= 2 ? 'on' : ''}">${i.severity >= 2 ? L('مهم', 'important') : L('ملاحظة', 'note')}</span>
              <div style="flex:1;min-width:140px">
                <div>${i.title}</div>
                <div class="small-note">${i.why}</div>
                <div class="small-note">${L('الحل', 'Fix')}: ${i.fix} · ${L('ثقة', 'confidence')} ${i.confidence}</div>
                ${i.verdict ? `<div class="small-note" style="margin-top:4px">${i.verdict.kind === 'error' ? L('خطأ', 'Error') : L('اقتراح', 'Suggestion')} · ${L('القواعد', 'Rules')}: ${(i.rules || []).join(' · ') || '—'} — ${i.verdict.why}</div>` : ''}
              </div>
            </div>`).join('')
          : `<p class="small-note">${L('مفيش مشاكل قابلة للقياس في التصميم ده.', 'No measurable issues in this design.')}</p>`;
      }
      const fixEl = root.querySelector('#an-fixes');
      if (fixEl) {
        fixEl.innerHTML = fixes.map((f) => `
          <div style="margin:8px 0;border:1px solid #332c26;border-radius:10px;padding:8px">
            <div class="row wrap" style="gap:6px;align-items:center">
              <strong style="flex:1;min-width:120px">${f.title}</strong>
              <button class="btn" data-preview="${f.id}">${L('معاينة', 'Preview')}</button>
              <button class="btn primary" data-apply="${f.id}">${L('طبّق', 'Apply')}</button>
            </div>
            <div class="small-note">${f.why}</div>
            ${f.verdict ? `<div class="small-note">${f.verdict.kind === 'error' ? L('خطأ', 'Error') : L('اقتراح', 'Suggestion')} · ${L('القواعد', 'Rules')}: ${(f.rules || []).join(' · ')}${f.spec ? ` · ${L('المقاس من القاعدة', 'Size from the rule')}: ${f.spec}` : ''}</div>` : ''}
            <div id="fix-preview-${f.id}" class="small-note" style="white-space:pre-wrap"></div>
          </div>`).join('');
        const stagedBar = root.querySelector('#an-staged');
        const paintStaged = () => {
          if (!stagedBar) return;
          const rows = store.stagedEditRows ? store.stagedEditRows() : [];
          const staged = store.edits && store.edits.staged;
          if (!rows.length || !staged) { stagedBar.hidden = true; stagedBar.innerHTML = ''; return; }
          stagedBar.hidden = false;
          stagedBar.innerHTML = `
            <div class="row wrap" style="gap:6px;align-items:center">
              <strong style="flex:1;min-width:120px">${L('تعديل جاهز', 'Ready to apply')}: ${staged.title}</strong>
              <button class="btn primary" id="an-staged-apply">${L('تطبيق', 'Apply')}</button>
              <button class="btn" id="an-staged-cancel">${L('إلغاء', 'Cancel')}</button>
            </div>
            <div class="small-note">${L('لسه مفيش حاجة اتغيّرت — المستند زي ما هو لحد ما تدوس تطبيق.', 'Nothing has changed yet — the document stays as it is until you press Apply.')}</div>
            <div class="small-note" style="white-space:pre-wrap;direction:ltr;text-align:left">${rows.map((r) => `${r.name}: ${r.fields.map((f) => `${f} ${r.before[f]} → ${r.after[f]}`).join(' · ')}`).join('\n')}</div>`;
          stagedBar.querySelector('#an-staged-apply').addEventListener('click', async () => {
            const out = store.applyStagedEdits();
            paintStaged();
            await run(true);
            if (status) status.textContent = out.ok ? L(`اتطبّق «${out.label}» على ${out.applied} طبقة — خطوة واحدة في التاريخ.`, `Applied "${out.label}" to ${out.applied} layer(s) — one history step.`) : L('مفيش حاجة اتطبّقت.', 'Nothing was applied.');
          });
          stagedBar.querySelector('#an-staged-cancel').addEventListener('click', () => {
            store.clearStagedEdits();
            paintStaged();
            if (status) status.textContent = L('اتلغى — المستند زي ما هو.', 'Cancelled — the document is unchanged.');
          });
        };
        fixEl.querySelectorAll('[data-preview]').forEach((btn) => btn.addEventListener('click', () => {
          const f = fixes.find((x) => x.id === btn.dataset.preview);
          const rows = previewSuggestion(store.doc, f) || [];
          const holder = root.querySelector(`#fix-preview-${f.id}`);
          if (holder) holder.textContent = rows.map((r) => `${r.name}: ${JSON.stringify(r.before)} → ${JSON.stringify(r.after)}`).join('\n');
          store.stageSuggestion(f);
          paintStaged();
        }));
        paintStaged();
        fixEl.querySelectorAll('[data-apply]').forEach((btn) => btn.addEventListener('click', async () => {
          const f = fixes.find((x) => x.id === btn.dataset.apply);
          const res = applySuggestion(store, f);
          await run(true);
          if (status) status.textContent = res.ok ? L(`اتطبّق على ${res.applied} طبقة — تقدر تعمل Undo.`, `Applied to ${res.applied} layer(s) — undoable.`) : L('مفيش حاجة اتطبّقت.', 'Nothing was applied.');
        }));
      }

      const gaps = root.querySelector('#an-gaps');
      if (gaps && r.negative) {
        gaps.innerHTML = `<p class="small-note">${L('تغطية الفراغات', 'Empty coverage')}: ${(r.negative.coverage * 100).toFixed(1)}% · ${L('مناطق كبيرة', 'large regions')}: ${r.negative.regions.length}</p>` +
          r.negative.regions.map((x) => `<div class="small-note" style="direction:ltr;font-family:monospace">${x.id} · x ${x.x} y ${x.y} · ${x.w}×${x.h} · ${x.area}px² · ${x.shape} · ${L('ثقة', 'confidence')} ${x.confidence}</div>`).join('');
        const map = gapMapDataUrl(r, store.doc);
        const holder = root.querySelector('#an-map');
        if (holder && map) holder.innerHTML = `<img alt="gap map" src="${map}" style="max-width:100%;border-radius:10px;border:1px solid #332c26">`;
      }
    };

    const run = async (force) => {
      if (status) status.textContent = L('بنحلّل…', 'analysing…');
      const res = await runAnalysis(store.doc, { force });
      if (!res.ok) { if (status) status.textContent = L('مفيش تصميم نحلّله.', 'There is no design to analyse.'); return; }
      paint(res);
      if (status) status.textContent = res.cached
        ? L(`نفس التصميم — النتيجة من الكاش (${res.tookMs}ms).`, `Same design — result came from the cache (${res.tookMs}ms).`)
        : L(`خلص في ${res.tookMs}ms على ${res.pixels ? `${res.pixels.width}×${res.pixels.height}` : 'الهندسة بس'}.`, `Done in ${res.tookMs}ms on ${res.pixels ? `${res.pixels.width}×${res.pixels.height}` : 'geometry only'}.`);
    };

    root.querySelector('#an-run')?.addEventListener('click', () => run(false));
    root.querySelector('#an-export')?.addEventListener('click', async () => {
      const payload = last || await runAnalysis(store.doc, {});
      if (!payload || !payload.result) return;
      const text = reportText(payload.result, store.doc, payload);
      const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pixexls-analysis-${Date.now()}.md`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (status) status.textContent = L('التقرير اتنزّل.', 'The report was downloaded.');
    });

    bindTextAi(root, store, { layerId: store.doc.activeLayerId, ar });
    // First open analyses straight away: the panel is a reading, not a form to fill.
    run(false);
  };

  return { title: L('تحليل التصميم', 'Design analysis'), html, bind };
}
