// «نضّف الملف» — a report first, then one button, then one undo. The plan is computed from the document
// and shown with numbers before anything is removed; the file size is measured on the real PSD, before
// and after, not promised from a pixel count.
import { getLang } from '../../core/i18n.js';
import { analyseCleanup, applyCleanup, describePlan, shrinkSmartObjects, SMART_STOP } from '../../engines/psd-clean.js';
import { lookFingerprint, compareLooks, describeLook, LOOK_STOP } from '../../engines/psd-look.js';
import { hasPendingImages } from '../../engines/paint-engine.js';

export function psdCleanSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const mb = (b) => `${Math.round((b / (1024 * 1024)) * 10) / 10}MB`;
  const plan = analyseCleanup(store.doc);

  const row = (label, value, note = '') => `<div class="row" style="justify-content:space-between;gap:8px;margin:2px 0">
    <span class="small-note">${label}</span>
    <span class="small-note" style="font-weight:600">${value}</span>
    ${note ? `<span class="small-note" style="opacity:.7">${note}</span>` : ''}
  </div>`;

  const html = `
    <div class="group">
      <h3>${L('تنضيف الملف', 'Clean the file')}</h3>
      <p class="small-note">${L('دي قراءة بس — مفيش حاجة اتشالت. الأرقام حجم بكسلات خام، والملف على الديسك أصغر بعد الضغط.', 'This is read-only — nothing has been removed. The numbers are raw pixel size; the file on disk is smaller after compression.')}</p>
      <div style="margin-top:8px">
        ${row(L('طبقات مخفية هتتشال', 'Hidden layers to remove'), String(plan.totals.layersRemoved), mb(plan.totals.bytesHidden))}
        ${row(L('بكسل برّا الأرت بورد', 'Pixels outside the artboard'), plan.totals.pixelsOutside.toLocaleString('en-US'), mb(plan.totals.bytesOutside))}
        ${row(L('smart objects أكبر من مقاسها', 'Smart objects bigger than they are'), String(plan.oversized.length), mb(plan.totals.bytesSmart))}
        ${row(L('هتفضل زي ما هي (مقفولة أو معلّمة)', 'Left alone (locked or kept)'), String(plan.kept.length))}
      </div>
      <p class="small-note" id="pc-summary" style="margin-top:8px">${describePlan(plan, ar)}</p>
    </div>

    <div class="group">
      <div class="row wrap" style="gap:8px">
        <button class="btn primary" id="pc-apply" type="button" ${plan.totals.bytesTotal === 0 ? 'disabled' : ''}>${L('نضّف الملف', 'Clean the file')}</button>
        <button class="btn" id="pc-undo" type="button" hidden>${L('تراجع', 'Undo')}</button>
      </div>
      <div class="small-note" id="pc-state" role="status" aria-live="polite" style="margin-top:8px"></div>
      <div class="small-note" id="pc-steps" style="margin-top:6px"></div>
      <div class="small-note" id="pc-size" style="margin-top:6px"></div>
    </div>`;

  function bind(root) {
    const applyBtn = root.querySelector('#pc-apply');
    const undoBtn = root.querySelector('#pc-undo');
    const state = root.querySelector('#pc-state');
    const sizeBox = root.querySelector('#pc-size');
    let snapshot = null;

    const psdSize = async () => {
      try {
        const { exportPsd } = await import('../../engines/export-engine.js');
        const r = await exportPsd(store.doc, { compressed: true });
        return r.blob.size;
      } catch { return 0; }
    };

    // Each step runs on its own and is judged before the next one starts: render the artboard before,
    // apply, render again, and put the step back if the picture moved past the stop threshold.
    const steps = () => [
      {
        key: 'hidden',
        name: L('شيل الطبقات المخفية', 'Remove hidden layers'),
        run: (doc) => applyCleanup(doc, analyseCleanup(doc), { crop: false, shrinkSmart: false })
      },
      {
        key: 'crop',
        name: L('قص اللي برّا الأرت بورد', 'Crop what sits outside the artboard'),
        run: (doc) => applyCleanup(doc, analyseCleanup(doc), { dropHidden: false, shrinkSmart: false })
      },
      {
        key: 'smart',
        name: L('تصغير الـsmart objects', 'Shrink oversized smart objects'),
        stop: SMART_STOP,
        run: async (doc) => {
          const out = await shrinkSmartObjects(doc, analyseCleanup(doc));
          if (!out.ok || !out.shrunk.length) return { ok: true, removed: [], cropped: [] };
          return { ok: true, removed: [], cropped: out.shrunk.map((z) => z.id), layers: out.layers, smartObjects: out.smartObjects, shrunk: out.shrunk };
        }
      }
    ];

    // A picture that has not decoded yet renders as nothing, and a blank render cannot prove the look
    // stayed the same — it made the crop step look broken twice. Wait for the pixels before measuring.
    const readyToLook = async (doc) => {
      for (let i = 0; i < 25; i += 1) {
        const pending = (doc.layers || []).some((l) => l.type === 'raster' && hasPendingImages(l));
        if (!pending) return true;
        await new Promise((r) => setTimeout(r, 80));
      }
      return false;
    };

    const stepLines = [];
    const paintSteps = () => {
      const box = root.querySelector('#pc-steps');
      if (box) box.innerHTML = stepLines.map((l) => `<div>${l}</div>`).join('');
    };

    applyBtn?.addEventListener('click', async () => {
      if (state) state.textContent = L('بيتقاس…', 'Measuring…');
      stepLines.length = 0; paintSteps();
      const fresh = analyseCleanup(store.doc);
      if (!fresh.totals.bytesTotal) { if (state) state.textContent = L('مفيش حاجة تتنضف.', 'Nothing to clean.'); return; }
      const before = await psdSize();
      // The snapshot is the whole document as it was: undo is putting it back, not reversing steps.
      snapshot = JSON.parse(JSON.stringify({ layers: store.doc.layers, groups: store.doc.groups, smartObjects: store.doc.smartObjects || {} }));

      let cur = { ...store.doc, layers: store.doc.layers.slice(), groups: (store.doc.groups || []).slice() };
      let applied = 0; let removedTotal = 0; let croppedTotal = 0; let shrunkTotal = 0;
      for (const step of steps()) {
        const out = await step.run(cur);
        if (!out || !out.ok) continue;
        const touched = (out.removed?.length || 0) + (out.cropped?.length || 0);
        if (!touched) { stepLines.push(`${step.name}: ${L('مفيش حاجة اتغيّرت.', 'nothing to change.')}`); paintSteps(); continue; }
        const ready = await readyToLook(cur);
        if (!ready) {
          stepLines.push(`${step.name}: ${L('اتأجلت — صور الطبقات لسه بتتحمّل.', 'held back — the layers are still loading.')}`);
          paintSteps();
          continue;
        }
        const fpBefore = lookFingerprint(cur);
        const candidate = { ...cur, layers: out.layers, ...(out.smartObjects ? { smartObjects: out.smartObjects } : {}) };
        const fpAfter = lookFingerprint(candidate);
        if (!fpBefore.ok || !fpAfter.ok || fpBefore.blank || fpAfter.blank) {
          // A blank or missing fingerprint cannot prove the look stayed the same, so the step is not taken.
          stepLines.push(`${step.name}: ${L('اتأجلت — مش قادر أتحقق من الشكل (الصورة فاضية أو مش اتقاست).', 'held back — could not verify the look (blank or unmeasured picture).')}`);
          paintSteps();
          continue;
        }
        const cmp = compareLooks(fpBefore, fpAfter, step.stop || undefined);
        if (!cmp.ok || !cmp.pass) {
          stepLines.push(`${step.name}: ${L('اترجعت', 'reverted')} — ${describeLook(cmp, ar ? 'ar' : 'en')}`);
          paintSteps();
          continue;
        }
        cur = candidate; applied += 1;
        if (step.key === 'hidden') removedTotal += out.removed?.length || 0;
        if (step.key === 'crop') croppedTotal += out.cropped?.length || 0;
        if (step.key === 'smart') shrunkTotal += out.shrunk?.length || 0;
        stepLines.push(`${step.name}: ${L('اتعملت', 'done')} — ${describeLook(cmp, ar ? 'ar' : 'en')}`);
        paintSteps();
      }

      if (!applied) {
        if (state) state.textContent = L('مفيش خطوة عدّت فحص الشكل — الملف زي ما هو.', 'No step passed the look check — the file is unchanged.');
        snapshot = null;
        return;
      }
      store.doc.layers = cur.layers;
      if (cur.groups) store.doc.groups = cur.groups;
      if (cur.smartObjects) store.doc.smartObjects = cur.smartObjects;
      store.commit?.('psd-clean', { coalesce: false });
      const after = await psdSize();
      const pct = before ? Math.round((1 - after / before) * 100) : 0;
      // Below a megabyte one decimal of a megabyte hides the whole saving, so the unit follows the size;
      // and when a step saves pixels but no bytes the panel says so instead of showing «−0%».
      const fmt = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)}MB` : `${Math.round(b / 1024)}KB`);
      const tail = after < before ? ` (−${pct}%)` : L(' — الحجم زي ما هو', ' — same size');
      if (sizeBox) sizeBox.textContent = L(`ملف PSD: ${fmt(before)} → ${fmt(after)}${tail}`, `PSD: ${fmt(before)} → ${fmt(after)}${tail}`);
      if (state) state.textContent = L(`اتشال ${removedTotal} طبقة، واتقص ${croppedTotal} عنصر، واتصغّر ${shrunkTotal} smart object. الحد: ${LOOK_STOP.meanDiff} مستوى من ٢٥٥ و${LOOK_STOP.changedPct}% من البكسلات.`, `Removed ${removedTotal} layers and cropped ${croppedTotal}. Stop threshold: ${LOOK_STOP.meanDiff} of 255 and ${LOOK_STOP.changedPct}% of pixels.`);
      if (undoBtn) undoBtn.hidden = false;
    });

    undoBtn?.addEventListener('click', () => {
      if (!snapshot) return;
      store.doc.layers = snapshot.layers;
      store.doc.groups = snapshot.groups;
      if (snapshot.smartObjects) store.doc.smartObjects = snapshot.smartObjects;
      store.commit?.('psd-clean-undo', { coalesce: false });
      snapshot = null;
      undoBtn.hidden = true;
      if (sizeBox) sizeBox.textContent = '';
      if (state) state.textContent = L('رجعت زي ما كانت.', 'Back to how it was.');
    });
  }

  return { title: L('تنضيف الملف', 'Clean the file'), html, bind };
}
