// Smart layers — detect the elements of a flat design and turn them into real layers.
// Everything is measured in this browser: no upload, no key. An extracted layer is an
// approximation of the original, and the panel says so before and after.
import { getLang } from '../../core/i18n.js';
import { detectionMapDataUrl, coverageOf } from '../../engines/layer-extraction.js';

export function extractSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  let detection = null;

  const KIND = {
    rect: L('مستطيل', 'Rectangle'),
    ellipse: L('شكل بيضاوي', 'Ellipse'),
    line: L('خط', 'Line'),
    image: L('شكل حر / صورة', 'Free shape / image'),
    'text-region': L('منطقة نص (مش مقروء)', 'Text region (not read)')
  };

  const html = `
    <div class="group">
      <div class="row wrap">
        <button class="btn primary" id="ex-run">${L('كشف الطبقات', 'Detect layers')}</button>
        <button class="btn" id="ex-apply" hidden>${L('حوّل لطبقات', 'Make layers')}</button>
      </div>
      <p class="small-note">${L('بيقرا بكسلات التصميم في المتصفح: لون الخلفية، ثم كل عنصر منفصل، ثم نوعه. الطبقة المستخرجة تقريبية — مش الطبقة الأصلية، وبتتحفظ كده معاها علامة.', 'Reads the design pixels in this browser: the background colour, then each separate element, then its type. An extracted layer is an approximation, not the original, and it is saved carrying that mark.')}</p>
      <p class="small-note" id="ex-status">${L('مفيش كشف لسه.', 'Nothing detected yet.')}</p>
    </div>
    <div class="group" id="ex-result" hidden>
      <h3>${L('اللي اتلقى', 'What was found')}</h3>
      <div id="ex-stats" class="small-note"></div>
      <div id="ex-map" style="margin:8px 0"></div>
      <label class="row" style="gap:6px"><input type="checkbox" id="ex-bg" checked> <span id="ex-bg-label"></span></label>
      <div id="ex-list"></div>
    </div>
    <div class="group">
      <p class="small-note">${L('مقروء النص (OCR) محتاج نموذج ومفتاح، فمش موجود — بنكشف مكان النص بس. مكتوب في قائمة «لسه» مع السبب.', 'Reading the characters (OCR) needs a model and a key, so it is not here — we detect where the text sits, nothing more. It is on the «still missing» list with the reason.')}</p>
    </div>`;

  const bind = (root) => {
    const status = root.querySelector('#ex-status');
    const result = root.querySelector('#ex-result');
    const applyBtn = root.querySelector('#ex-apply');

    const paint = () => {
      const seg = detection.seg;
      const cov = coverageOf(seg);
      root.querySelector('#ex-stats').textContent = L(
        `${seg.elements.length} عنصر · تغطية ${cov}٪ من البكسلات · شبكة ${seg.stats.grid} · ${seg.stats.ms}ms · خلفية ${seg.background.transparent ? 'شفافة' : seg.background.hex}`,
        `${seg.elements.length} elements · ${cov}% of pixels covered · ${seg.stats.grid} grid · ${seg.stats.ms}ms · background ${seg.background.transparent ? 'transparent' : seg.background.hex}`
      );
      root.querySelector('#ex-map').innerHTML = `<img alt="" style="max-width:100%;border-radius:8px;display:block" src="${detectionMapDataUrl(seg)}">`;
      root.querySelector('#ex-bg-label').textContent = L(
        `الخلفية (${seg.background.transparent ? 'شفافة' : seg.background.hex}) — طبقة تحت كل العناصر`,
        `Background (${seg.background.transparent ? 'transparent' : seg.background.hex}) — a layer under everything`
      );
      root.querySelector('#ex-list').innerHTML = seg.elements.map((el) => `
        <label class="row" style="gap:6px;align-items:flex-start;margin:4px 0">
          <input type="checkbox" data-el="${el.index}" checked>
          <span style="flex:1">
            <b>${el.index}. ${KIND[el.kind] || el.kind}</b>
            <span class="small-note"> — ${el.w}×${el.h} ${L('عند', 'at')} <span dir="ltr">${el.x}, ${el.y}</span> · ${L('ثقة', 'confidence')} ${el.confidence}${el.kind === 'text-region' ? ` · ${el.glyphs} ${L('قطعة', 'pieces')}` : ''}</span>
          </span>
        </label>`).join('');
      result.hidden = false;
      applyBtn.hidden = false;
    };

    root.querySelector('#ex-run').addEventListener('click', async () => {
      status.textContent = L('بيدوّر على العناصر…', 'Looking for elements…');
      await new Promise((r) => setTimeout(r, 0));
      const res = await store.detectSmartLayers({});
      if (!res.ok) {
        status.textContent = L('محتاج تصميم فيه محتوى الأول.', 'Needs a design with content first.');
        return;
      }
      detection = res;
      const from = res.source.from === 'layer' ? L('الطبقة المحددة', 'the selected layer') : L('التصميم كله', 'the whole design');
      status.textContent = L(`اتلقى ${res.seg.elements.length} عنصر من ${from}.`, `Found ${res.seg.elements.length} elements from ${from}.`);
      paint();
    });

    applyBtn.addEventListener('click', () => {
      if (!detection) return;
      const include = [...root.querySelectorAll('[data-el]')].filter((c) => c.checked).map((c) => Number(c.dataset.el));
      if (!include.length && !root.querySelector('#ex-bg').checked) {
        status.textContent = L('مختارش حاجة — علّم على عنصر واحد على الأقل.', 'Nothing selected — tick at least one element.');
        return;
      }
      const names = {
        background: L('الخلفية', 'Background'),
        rect: L('مستطيل', 'Rectangle'),
        ellipse: L('شكل بيضاوي', 'Ellipse'),
        line: L('خط', 'Line'),
        image: L('عنصر', 'Element'),
        'text-region': L('منطقة نص', 'Text region')
      };
      const out = store.applySmartLayers(detection, { include, includeBackground: root.querySelector('#ex-bg').checked, names });
      if (!out.ok) { status.textContent = L('معرفتش أحوّل — جرّب تاني.', 'Could not convert — try again.'); return; }
      status.textContent = L(`اتعمل ${out.count} طبقة — كلها تقريبية ومعلّمة كده، والـUndo شغال.`, `${out.count} layers created — all marked as approximations, and undo works.`);
      applyBtn.hidden = true;
      if (handlers.toast) handlers.toast('smartLayersDone');
    });
  };

  return { title: L('الطبقات الذكية', 'Smart layers'), html, bind };
}
