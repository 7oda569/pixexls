// Information Details — what the design actually is, measured. Read-only: nothing here edits the
// document, and every section says where its numbers came from.
import { getLang } from '../../core/i18n.js';
import { runAnalysis, gapMapDataUrl, reportText } from '../../engines/analysis-runner.js';
import { diagnose, suggestFixes, previewSuggestion, applySuggestion } from '../../engines/design-diagnosis.js';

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
    <div class="group" id="an-diag-group" hidden>
      <h3>${L('التشخيص', 'Diagnosis')}</h3>
      <p class="small-note">${L('كل بند قياس برقم وثقة — مش حكم على ذوقك. التصميم المختلف مش غلط.', 'Every line is a measurement with a confidence, not a verdict on taste. A different design is not a wrong one.')}</p>
      <div id="an-diag"></div>
    </div>
    <div class="group" id="an-fix-group" hidden>
      <h3>${L('اقتراحات', 'Suggestions')}</h3>
      <p class="small-note">${L('كل اقتراح بيعرض قبل/بعد، ومفيش حاجة بتتغيّر غير لما تدوس «طبّق» — وبعدها تقدر تعمل Undo.', 'Each suggestion shows before/after; nothing changes until you press Apply — and it stays undoable.')}</p>
      <div id="an-fixes"></div>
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
            <div id="fix-preview-${f.id}" class="small-note" style="white-space:pre-wrap"></div>
          </div>`).join('');
        fixEl.querySelectorAll('[data-preview]').forEach((btn) => btn.addEventListener('click', () => {
          const f = fixes.find((x) => x.id === btn.dataset.preview);
          const rows = previewSuggestion(store.doc, f) || [];
          const holder = root.querySelector(`#fix-preview-${f.id}`);
          if (holder) holder.textContent = rows.map((r) => `${r.name}: ${JSON.stringify(r.before)} → ${JSON.stringify(r.after)}`).join('\n');
        }));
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

    // First open analyses straight away: the panel is a reading, not a form to fill.
    run(false);
  };

  return { title: L('تحليل التصميم', 'Design analysis'), html, bind };
}
