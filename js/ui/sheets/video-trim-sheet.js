// Video clip panel — import a clip, pick the piece you want, get a new file. The cut is honest
// about its cost: the browser re-encodes while the clip plays, so the wait matches the length.
import { t, getLang } from '../../core/i18n.js';
import { readVideoMeta, trimVideo, frameAt, clampRange, formatTime, pickVideoMime } from '../../engines/video-trim-engine.js';
import { saveVideoAsset, stillFromAsset } from '../../engines/video-layer-engine.js';

export function videoTrimSheet(store, deps = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const html = `
    <div class="group">
      <h3>${L('قص كليب فيديو', 'Cut a video clip')}</h3>
      <p class="small-note">${L('اختار كليب من جهازك، حدّد من فين لفين، وهيطلعلك كليب جديد بالجزء اللي عايزه. المتصفح بيعيد ترميز الكليب وهو شغّال، فالقص بياخد وقت قد طول الجزء تقريبًا — وبيتشغّل بصوت أثناء القص.', 'Pick a clip, mark where it starts and ends, and get a new file with just that piece. The browser re-encodes while the clip plays, so the cut takes about as long as the piece — and it plays with sound while cutting.')}</p>
      <input type="file" id="vt-file" class="input" accept="video/*">
      <p class="small-note" id="vt-meta"></p>
      <video id="vt-preview" controls playsinline style="width:100%;max-width:520px;border-radius:10px;background:#000;display:none"></video>
      <div id="vt-range" hidden>
        <label class="small-note">${L('من', 'From')} <span id="vt-start-label">0:00.0</span></label>
        <input type="range" id="vt-start" min="0" max="10" step="0.1" value="0" style="width:100%">
        <label class="small-note">${L('لـ', 'To')} <span id="vt-end-label">0:00.0</span></label>
        <input type="range" id="vt-end" min="0" max="10" step="0.1" value="0" style="width:100%">
        <p class="small-note" id="vt-length"></p>
        <button class="btn primary" id="vt-cut">${L('اقصّ الجزء ده', 'Cut this piece')}</button>
      </div>
      <div id="vt-progress-wrap" hidden style="margin-top:8px">
        <div style="height:8px;border-radius:6px;background:#2a2521;overflow:hidden">
          <div id="vt-progress" style="height:100%;width:0%;background:var(--accent);transition:width .2s linear"></div>
        </div>
        <p class="small-note" id="vt-status"></p>
      </div>
      <p class="small-note" id="vt-error" style="color:#e08a7a"></p>
    </div>
    <div class="group" id="vt-result" hidden>
      <h3>${L('النتيجة', 'Result')}</h3>
      <video id="vt-out" controls playsinline style="width:100%;max-width:520px;border-radius:10px;background:#000"></video>
      <p class="small-note" id="vt-out-meta"></p>
      <div class="row wrap">
        <button class="btn primary" id="vt-download">${L('نزّل الكليب', 'Download the clip')}</button>
        <button class="btn" id="vt-still">${L('حطّ الفريم الحالي كصورة', 'Use the current frame as an image')}</button>
        <button class="btn primary" id="vt-as-layer">${L('حطّ الكليب كطبقة في التصميم', 'Put the clip in the design as a layer')}</button>
      </div>
    </div>`;

  function bind(root) {
    const fileInput = root.querySelector('#vt-file');
    const meta = root.querySelector('#vt-meta');
    const preview = root.querySelector('#vt-preview');
    const rangeBox = root.querySelector('#vt-range');
    const startEl = root.querySelector('#vt-start');
    const endEl = root.querySelector('#vt-end');
    const startLabel = root.querySelector('#vt-start-label');
    const endLabel = root.querySelector('#vt-end-label');
    const lengthNote = root.querySelector('#vt-length');
    const cutBtn = root.querySelector('#vt-cut');
    const wrap = root.querySelector('#vt-progress-wrap');
    const bar = root.querySelector('#vt-progress');
    const status = root.querySelector('#vt-status');
    const errorEl = root.querySelector('#vt-error');
    const resultBox = root.querySelector('#vt-result');
    const outVideo = root.querySelector('#vt-out');
    const outMeta = root.querySelector('#vt-out-meta');
    let source = null;
    let duration = 0;
    let result = null;
    let sourceUrl = null;
    let resultUrl = null;

    const syncLabels = () => {
      const r = clampRange(Number(startEl.value), Number(endEl.value), duration);
      startLabel.textContent = formatTime(Number(startEl.value));
      endLabel.textContent = formatTime(Number(endEl.value));
      lengthNote.textContent = L(`الجزء: ${r.length} ثانية`, `piece: ${r.length}s`);
      if (Number(endEl.value) <= Number(startEl.value)) endEl.value = String(Math.min(duration, Number(startEl.value) + 0.5));
    };

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      errorEl.textContent = '';
      resultBox.hidden = true;
      if (!file) return;
      source = file;
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      sourceUrl = URL.createObjectURL(file);
      preview.src = sourceUrl;
      preview.style.display = 'block';
      const info = await readVideoMeta(file);
      if (!info.ok) { errorEl.textContent = L('الملف مش فيديو مقروء', 'the file is not a readable video'); rangeBox.hidden = true; return; }
      duration = info.duration;
      // Small clips read better in kilobytes; a 10 KB test clip is not "0.0 MB".
      const size = file.size >= 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`;
      meta.textContent = `${formatTime(duration)} · ${info.width}×${info.height} · ${size}`;
      startEl.max = String(duration);
      endEl.max = String(duration);
      startEl.value = '0';
      endEl.value = String(duration);
      rangeBox.hidden = false;
      syncLabels();
    });

    startEl.addEventListener('input', syncLabels);
    endEl.addEventListener('input', syncLabels);

    cutBtn.addEventListener('click', async () => {
      if (!source) { errorEl.textContent = L('اختار كليب الأول', 'pick a clip first'); return; }
      errorEl.textContent = '';
      resultBox.hidden = true;
      const r = clampRange(Number(startEl.value), Number(endEl.value), duration);
      cutBtn.disabled = true;
      wrap.hidden = false;
      bar.style.width = '2%';
      status.textContent = L('بيقصّ…', 'cutting…');
      const out = await trimVideo(source, {
        start: r.start,
        end: r.end,
        onProgress: (p) => {
          bar.style.width = `${Math.max(2, Math.min(99, p.progress * 100))}%`;
          status.textContent = L(`بيقصّ… ${formatTime(p.current)} من ${formatTime(r.end)}`, `cutting… ${formatTime(p.current)} of ${formatTime(r.end)}`);
        }
      });
      cutBtn.disabled = false;
      if (!out.ok) {
        wrap.hidden = true;
        errorEl.textContent = L('مقدرتش أقصّ الكليب — جرّب كليب تاني أو صيغة تانية', 'could not cut the clip — try another clip or format');
        return;
      }
      result = out;
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      resultUrl = URL.createObjectURL(out.blob);
      outVideo.src = resultUrl;
      outMeta.textContent = L(`${out.range.length} ثانية · ${(out.bytes / 1024).toFixed(0)} كيلوبايت · الصيغة ${out.mime.split(';')[0]}`, `${out.range.length}s · ${(out.bytes / 1024).toFixed(0)} KB · ${out.mime.split(';')[0]}`);
      resultBox.hidden = false;
      bar.style.width = '100%';
      status.textContent = L('خلص', 'done');
      if (resultBox.scrollIntoView) resultBox.scrollIntoView({ block: 'center' });
    });

    root.querySelector('#vt-download').addEventListener('click', () => {
      if (!result || !resultUrl) return;
      const a = document.createElement('a');
      a.href = resultUrl;
      a.download = `clip-${result.range.start}-${result.range.end}.${result.mime.includes('mp4') ? 'mp4' : 'webm'}`;
      a.click();
    });

    // The cut and the layer are one flow: the trimmed clip goes straight into the design.
    root.querySelector('#vt-as-layer').addEventListener('click', async () => {
      if (!result) { errorEl.textContent = L('اقصّ الجزء الأول', 'cut the piece first'); return; }
      const assetId = `vid-${Date.now().toString(36)}`;
      const saved = await saveVideoAsset(assetId, result.blob, { name: 'clip-cut' });
      if (!saved.ok) { errorEl.textContent = L('مقدرتش أحفظ الكليب', 'could not store the clip'); return; }
      const still = await stillFromAsset(assetId, 0.1);
      const layer = store.addVideoLayer({
        assetId,
        w: still.ok ? still.width : 640,
        h: still.ok ? still.height : 360,
        duration: result.range.length,
        poster: still.ok ? still.dataUrl : null,
        name: L('كليب مقصوص', 'cut clip')
      });
      if (!layer) { errorEl.textContent = L('مقدرتش أضيف الطبقة', 'could not add the layer'); return; }
      store.bus.emit('toast', 'vtAddedAsLayer');
      if (deps.openLayerSheet) deps.openLayerSheet();
    });

    root.querySelector('#vt-still').addEventListener('click', async () => {
      if (!source) return;
      const at = outVideo.currentTime || Number(startEl.value);
      const still = await frameAt(source, at);
      if (!still.ok) { errorEl.textContent = L('مقدرتش آخد الفريم', 'could not grab the frame'); return; }
      if (deps.addImageLayer) deps.addImageLayer(still.dataUrl, still.width, still.height);
      store.bus.emit('toast', 'vtFrameAdded');
    });

    if (!pickVideoMime()) {
      cutBtn.disabled = true;
      errorEl.textContent = L('المتصفح ده مش بيسجّل فيديو — القص مش هيشتغل فيه', 'this browser cannot record video — cutting will not work here');
    }
  }

  return { title: L('قص كليب فيديو', 'Cut a video clip'), html, bind };
}
