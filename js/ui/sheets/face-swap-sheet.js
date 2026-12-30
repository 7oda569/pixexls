// Face swap panel — a face photo and a target photo go out, one swapped photo comes back as a
// suggestion the user can keep or throw away. The free Space sends no percentage, so the bar is
// built from elapsed time against the measured duration and the panel says so.
import { t, getLang } from '../../core/i18n.js';
import { checkFile, reasonText } from '../../engines/file-guard.js';
import { runFaceSwap, failureMessage, SWAP_MODELS } from '../../engines/face-swap-engine.js';

// What each server actually takes, measured. The primary has never returned an image (it answers
// `event: error` in about 0.2 s), so in practice the backup's seven seconds is what the user waits —
// and that is the number the bar follows.
const EXPECTED_MS = {
  primary: { quality: 95000, fast: 32000 },
  backup: { quality: 9000, fast: 9000 }
};

function fileToBlob(file) { return file instanceof Blob ? file : null; }

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('read'));
    reader.readAsDataURL(blob);
  });
}

export function faceSwapSheet(store, deps = {}) {
  const L = (a, e) => (getLang() === 'ar' ? a : e);
  const target = store.faceSwapTarget ? store.faceSwapTarget() : { ok: false, reason: 'noLayer' };
  const canUseLayer = !!target.ok;
  const html = `
    <div class="group">
      <h3>${t('faceSwap')}</h3>
      <p class="small-note">${t('faceSwapHint')}</p>
      <p class="small-note" style="color:#d9b48a">${t('faceSwapQualityDown')}</p>
      <p class="small-note" id="fs-external" style="border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin:6px 0">
        ${L('الصورتين بيتبعتوا لمساحة عامة على Hugging Face (', 'Both photos are sent to a public Hugging Face Space (')}<span dir="ltr">tonyassi-face-swap.hf.space</span>${L(') — مش سيرفرنا، ومش بنخزّنهم عندنا. لو الصورة فيها حد مش موافق، متنزّلهاش.', ') — not our server, and we do not store them. If someone in the photo has not agreed, do not upload it.')}
        <br><span id="fs-retention">${L('الملف الناتج بيرجع من عندهم كرابط، إحنا بنحمّله ونحوّله نسخة محلية — بس المزوّد ممكن يحتفظ بالملف على تخزينه ومش في إيدنا نمسحه.', 'The result comes back as a link from their storage; we download it and keep a local copy — but the provider may keep the file on its storage and we cannot delete it.')}</span>
      </p>
      <label class="small-note">${t('faceSwapFace')}</label>
      <input type="file" id="fs-face" class="input" accept="image/*">
      <label class="small-note">${t('faceSwapTarget')}</label>
      <input type="file" id="fs-target" class="input" accept="image/*">
      <label class="row" style="gap:6px;align-items:center">
        <input type="checkbox" id="fs-use-layer" ${canUseLayer ? 'checked' : 'disabled'}>
        <span class="small-note">${canUseLayer ? t('faceSwapUseLayer') : t('faceSwapNoLayer')}</span>
      </label>
      <label class="small-note">${t('faceSwapQuality')}</label>
      <select id="fs-model" class="input">
        ${SWAP_MODELS.map((m) => `<option value="${m.id}">${m.id === 'quality' ? t('faceSwapQualityOptionDown') : m.ar}</option>`).join('')}
      </select>
      <label class="small-note">${t('faceSwapWhichFace')}</label>
      <select id="fs-index" class="input">
        ${[0, 1, 2, 3, 4].map((i) => `<option value="${i}">${i + 1}</option>`).join('')}
      </select>
      <label class="small-note">${t('faceSwapRestore')}</label>
      <select id="fs-restore" class="input">
        <option value="0.7">0.7</option>
        <option value="0.85">0.85</option>
        <option value="1">1.0</option>
      </select>
      <button class="chip" id="fs-go">${t('faceSwapStart')}</button>
      <div id="fs-progress-wrap" hidden>
        <div style="height:8px;border-radius:6px;background:#2a2521;overflow:hidden">
          <div id="fs-progress" style="height:100%;width:0%;background:var(--accent);transition:width .3s linear"></div>
        </div>
        <p class="small-note" id="fs-status"></p>
      </div>
      <p class="small-note" id="fs-error" style="color:#e08a7a"></p>
    </div>
    <div class="group" id="fs-result" hidden>
      <h3>${t('faceSwapResult')}</h3>
      <img id="fs-preview" alt="" style="max-width:320px;max-height:320px;border-radius:8px;display:block;object-fit:contain">
      <div class="row wrap">
        <button class="chip" id="fs-apply">${t('faceSwapApply')}</button>
        <button class="chip" id="fs-discard">${t('faceSwapDiscard')}</button>
      </div>
    </div>`;

  function bind(root) {
    const faceInput = root.querySelector('#fs-face');
    const targetInput = root.querySelector('#fs-target');
    const useLayer = root.querySelector('#fs-use-layer');
    const modelSel = root.querySelector('#fs-model');
    const indexSel = root.querySelector('#fs-index');
    const restoreSel = root.querySelector('#fs-restore');
    const go = root.querySelector('#fs-go');
    const wrap = root.querySelector('#fs-progress-wrap');
    const bar = root.querySelector('#fs-progress');
    const status = root.querySelector('#fs-status');
    const errorEl = root.querySelector('#fs-error');
    const resultBox = root.querySelector('#fs-result');
    const preview = root.querySelector('#fs-preview');
    let result = null;
    let timer = null;

    // Checked the moment a file is picked, not when Start is pressed: a renamed page left sitting in
    // the field looks accepted until the user clicks, and that silence is the bug.
    const picked = { face: null, target: null };
    const syncGo = () => {
      const bad = (picked.face && !picked.face.ok) || (picked.target && !picked.target.ok);
      go.disabled = !!bad;
    };
    const checkPick = async (which, input) => {
      const file = input.files && input.files[0];
      if (!file) { picked[which] = null; syncGo(); return; }
      const guard = await checkFile(file, { expect: 'image' }).catch(() => ({ ok: false, reason: 'read' }));
      picked[which] = guard;
      if (!guard.ok) errorEl.textContent = `${reasonText(guard.reason, getLang() === 'ar')} — ${file.name}`;
      else if (errorEl.textContent && /مش عارف نوع الملف|not be read from its contents|مش مسموح|not allowed/.test(errorEl.textContent)) errorEl.textContent = '';
      syncGo();
    };
    faceInput?.addEventListener('change', () => checkPick('face', faceInput));
    targetInput?.addEventListener('change', () => checkPick('target', targetInput));

    function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

    function setBar(pct, text) {
      bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      if (text != null) status.textContent = text;
    }

    go.addEventListener('click', async () => {
      errorEl.textContent = '';
      resultBox.hidden = true;
      result = null;
      const faceFile = faceInput.files && faceInput.files[0];
      if (!faceFile) { errorEl.textContent = t('faceSwapNeedFace'); return; }
      // The bytes decide the type, not the extension (req. 336): a page renamed .png must not be sent
      // to a model. Both photos are checked before anything leaves the browser.
      const faceGuard = await checkFile(faceFile, { expect: 'image' }).catch(() => ({ ok: false, reason: 'read' }));
      if (!faceGuard.ok) {
        errorEl.textContent = `${reasonText(faceGuard.reason, getLang() === 'ar')} — ${faceFile.name}`;
        return;
      }
      let targetBlob = targetInput.files && targetInput.files[0];
      if (targetBlob) {
        const targetGuard = await checkFile(targetBlob, { expect: 'image' }).catch(() => ({ ok: false, reason: 'read' }));
        if (!targetGuard.ok) {
          errorEl.textContent = `${reasonText(targetGuard.reason, getLang() === 'ar')} — ${targetBlob.name || ''}`;
          return;
        }
      }
      if (useLayer.checked && target.ok) {
        const blob = await new Promise((resolve) => {
          const c = target.bitmap;
          if (c && c.toBlob) c.toBlob((b) => resolve(b), 'image/png');
          else resolve(null);
        });
        if (blob) targetBlob = blob;
      }
      if (!targetBlob) { errorEl.textContent = t('faceSwapNeedTarget'); return; }
      const model = modelSel.value;
      // The bar follows the server that is actually running, and restarts when the request falls
      // through to the next one, so the percentage never describes a path that is not happening.
      let expected = (EXPECTED_MS.primary[model] || 95000);
      let attemptStart = Date.now();
      let server = 'primary';
      go.disabled = true;
      wrap.hidden = false;
      setBar(3, t('faceSwapUploading'));
      timer = setInterval(() => {
        const elapsed = Date.now() - attemptStart;
        const pct = Math.min(95, 5 + (elapsed / expected) * 90);
        const secs = Math.round(elapsed / 1000);
        const where = server === 'backup' ? ` · ${t('faceSwapTryingBackup')}` : '';
        setBar(pct, `${t('faceSwapWorking')} ${secs} ${t('faceSwapSeconds')}${where} · ${t('faceSwapEstimate')}`);
      }, 500);
      const out = await runFaceSwap({
        sourceBlob: fileToBlob(faceFile),
        targetBlob,
        model,
        targetIndex: Number(indexSel.value) || 0,
        restore: Number(restoreSel.value) || 0.7,
        onStage: (s) => {
          if (s.space && s.space !== server) {
            server = s.space;
            attemptStart = Date.now();
            expected = EXPECTED_MS[server]?.[model] || EXPECTED_MS.primary[model] || 95000;
          }
          if (s.stage === 'upload') setBar(4, t('faceSwapUploading'));
          else setBar(6, t('faceSwapWorking'));
        }
      });
      stopTimer();
      go.disabled = false;
      if (!out.ok) {
        setBar(0, '');
        wrap.hidden = true;
        errorEl.textContent = failureMessage(out.reason, true);
        return;
      }
      const dataUrl = await blobToDataUrl(out.blob);
      result = { dataUrl, layerId: target.ok ? target.layerId : null, ms: out.ms };
      preview.src = dataUrl;
      resultBox.hidden = false;
      // The panel is tall: bring the preview into view so "done" is never the last thing on screen.
      if (resultBox.scrollIntoView) resultBox.scrollIntoView({ block: 'center' });
      const secs = Math.round(out.ms / 1000);
      // Say which server did the work: the backup is much faster and visibly lower quality.
      const where = out.space === 'backup' ? ` · ${t('faceSwapBackupNote')}` : '';
      setBar(100, `${t('faceSwapDone')} · ${secs} ${t('faceSwapSeconds')}${where}`);
      if (!target.ok) {
        // No picture layer to replace: the result still becomes a new layer the user can place.
        if (deps.addImageLayer) deps.addImageLayer(dataUrl);
        errorEl.textContent = t('faceSwapAsNewLayer');
      }
    });

    root.querySelector('#fs-apply').addEventListener('click', () => {
      if (!result) return;
      if (!result.layerId) { store.bus.emit('toast', 'faceSwapAsNewLayer'); return; }
      const out = store.applyFaceSwap(result.layerId, result.dataUrl);
      store.bus.emit('toast', out.ok ? 'faceSwapApplied' : (out.reason || 'faceSwapFailed'));
      if (out.ok) {
        resultBox.hidden = true;
        result = null;
        if (deps.refresh) deps.refresh();
      }
    });

    root.querySelector('#fs-discard').addEventListener('click', () => {
      store.clearStagedEdits && store.clearStagedEdits();
      resultBox.hidden = true;
      result = null;
      wrap.hidden = true;
      setBar(0, '');
      store.bus.emit('toast', 'faceSwapDiscarded');
    });
  }

  return { title: t('faceSwap'), html, bind };
}
