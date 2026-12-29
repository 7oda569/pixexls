// Video layer panel — import a clip into the design, play it on the canvas, trim it, and export the
// moving part. The panel says out loud that the still exports carry one frame, not the motion.
import { t, getLang } from '../../core/i18n.js';
import { readVideoMeta } from '../../engines/video-trim-engine.js';
import {
  saveVideoAsset, stillFromAsset, recordVideoClip, pickRecordMime
} from '../../engines/video-layer-engine.js';
import { exportVideoClipGif } from '../../engines/gif-engine.js';
import { downloadBlob } from '../../engines/export-engine.js';

export function videoLayerSheet(store, deps = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const active = store.active;
  const layer = active && active.type === 'video' ? active : null;
  const anyVideo = (store.doc?.layers || []).some((l) => l.type === 'video');
  const target = layer || (store.doc?.layers || []).find((l) => l.type === 'video') || null;
  const fmt = (s) => {
    const v = Math.max(0, Number(s) || 0);
    const m = Math.floor(v / 60);
    return `${m}:${(v - m * 60).toFixed(1).padStart(4, '0')}`;
  };

  const html = `
    <div class="group">
      <h3>${L('كليب فيديو في التصميم', 'A video clip in the design')}</h3>
      <p class="small-note">${L('الكليب بيتحفظ جوه البرنامج (IndexedDB) مش في ملف المشروع، فالمشروع بيفضل خفيف. بيتشاف ويتشغّل على الكانفس مباشرة.', 'The clip is stored inside the app (IndexedDB), not in the project file, so the project stays small. It shows and plays straight on the canvas.')}</p>
      <input type="file" id="vl-file" class="input" accept="video/*">
      <button class="btn" id="vl-open-trim">${L('عايز تقصّ كليب الأول؟ افتح أداة القص', 'Need to cut a clip first? Open the trim tool')}</button>
      <p class="small-note" id="vl-storage"></p>
      <p class="small-note" id="vl-note">${target ? L(`الكليب الحالي: ${fmt(target.duration || target.trimEnd)} · ${target.w}×${target.h}`, `current clip: ${fmt(target.duration || target.trimEnd)} · ${target.w}×${target.h}`) : ''}</p>
    </div>
    ${target ? `
    <div class="group">
      <h3>${L('التشغيل', 'Playback')}</h3>
      <div class="row wrap">
        <button class="btn primary" id="vl-play">${L('تشغيل/إيقاف', 'Play / pause')}</button>
        <label class="row" style="gap:6px"><input type="checkbox" id="vl-loop" ${target.loop !== false ? 'checked' : ''}><span class="lbl">${L('تكرار', 'Loop')}</span></label>
        <label class="row" style="gap:6px"><input type="checkbox" id="vl-mute" ${target.muted !== false ? 'checked' : ''}><span class="lbl">${L('كتم', 'Mute')}</span></label>
      </div>
      <div class="row wrap" style="margin-top:6px">
        <span class="lbl">${L('السرعة', 'Speed')}</span>
        ${[0.5, 1, 1.5, 2].map((v) => `<button class="chip ${(target.speed ?? 1) === v ? 'on' : ''}" data-vspeed="${v}">${v}×</button>`).join('')}
      </div>
      <p class="small-note">${L('السرعة بتتحفظ مع المشروع وبتشتغل في التشغيل على الكانفس.', 'The speed is saved with the project and applies to playback on the canvas.')}</p>
      <p class="small-note" id="vl-state">${L('واقف', 'paused')}</p>
    </div>
    <div class="group">
      <h3>${L('الجزء اللي بيتشغّل', 'The piece that plays')}</h3>
      <label class="small-note">${L('من', 'From')} <span id="vl-start-label">${fmt(target.trimStart)}</span></label>
      <input type="range" id="vl-start" min="0" max="${Math.max(0.1, target.duration || target.trimEnd || 1)}" step="0.1" value="${target.trimStart || 0}" style="width:100%">
      <label class="small-note">${L('لـ', 'To')} <span id="vl-end-label">${fmt(target.trimEnd)}</span></label>
      <input type="range" id="vl-end" min="0" max="${Math.max(0.1, target.duration || target.trimEnd || 1)}" step="0.1" value="${target.trimEnd || 0}" style="width:100%">
      <div class="row wrap" style="margin-top:6px">
        <button class="btn" id="vl-poster">${L('استخدم الفريم الحالي كصورة', 'Use the current frame as an image')}</button>
      </div>
    </div>
    <div class="group">
      <h3>${L('تصدير الحركة', 'Export the motion')}</h3>
      <p class="small-note" style="color:#e0b072">${L('ده تسجيل سريع للكانفس: لحد ١٠ إطار/ثانية وبدون صوت. للفيديو الكامل (٣٠ إطار + مسارات الصوت + ffmpeg) استخدم زرار MP4 في اللوحة الزمنية.', 'This is a quick canvas recording: up to 10 fps and no sound. For the full video (30 fps + audio tracks + ffmpeg) use the MP4 button in the timeline.')}</p>
      <p class="small-note">${L('التصدير العادي (PNG/JPG/PDF) بياخد فريم واحد بس — البوستر أو الفريم الحالي. لو عايز الحركة، صدّرها من هنا: المتصفح بيسجّل الكانفس وهو شغّال، فالمدة قد طول الجزء.', 'The normal export (PNG/JPG/PDF) carries a single frame — the poster or the current one. For motion, export it here: the browser records the canvas while it plays, so it takes about the length of the piece.')}</p>
      <label class="small-note">${L('حجم التصدير', 'Export size')}</label>
      <select id="vl-scale" class="input">
        <option value="1">${L('كامل (١٠٠٪)', 'full (100%)')}</option>
        <option value="0.5">${L('نص (أسرع وأخف)', 'half (faster, smaller)')}</option>
        <option value="0.35">${L('تلث (أخف)', 'a third (lightest)')}</option>
      </select>
      <label class="small-note">${L('سرعة الـGIF', 'GIF frame rate')}</label>
      <select id="vl-fps" class="input">
        <option value="4">4 ${L('إطار/ثانية', 'fps')}</option>
        <option value="6" selected>6 ${L('إطار/ثانية', 'fps')}</option>
        <option value="10">10 ${L('إطار/ثانية', 'fps')}</option>
      </select>
      <div class="row wrap">
        <button class="btn" id="vl-mp4">${L('تسجيل سريع (بدون صوت · لحد ١٠ إطار/ثانية)', 'Quick recording (no sound · up to 10 fps)')}</button>
        <button class="btn" id="vl-gif">${L('صدّر حركة (GIF)', 'Export motion (GIF)')}</button>
      </div>
      <div id="vl-progress-wrap" hidden style="margin-top:8px">
        <div style="height:8px;border-radius:6px;background:#2a2521;overflow:hidden">
          <div id="vl-progress" style="height:100%;width:0%;background:var(--accent);transition:width .2s linear"></div>
        </div>
        <p class="small-note" id="vl-progress-note"></p>
      </div>
      <p class="small-note" id="vl-error" style="color:#e08a7a"></p>
    </div>` : `
    <div class="group">
      <p class="small-note">${L('مفيش كليب في التصميم لسه — استورد واحد من فوق.', 'No clip in the design yet — import one above.')}</p>
    </div>`}`;

  function bind(root) {
    const note = root.querySelector('#vl-note');
    const errorEl = root.querySelector('#vl-error');
    const wrap = root.querySelector('#vl-progress-wrap');
    const bar = root.querySelector('#vl-progress');
    const progressNote = root.querySelector('#vl-progress-note');
    const refresh = () => { if (deps.refresh) deps.refresh(); };

    // What the clips cost on this device — a number, not a guess.
    const storageEl = root.querySelector('#vl-storage');
    if (storageEl) {
      (async () => {
        try {
          const count = (await (await import('../../core/idb.js')).idb.video.all()).length;
          let used = '';
          if (navigator.storage && navigator.storage.estimate) {
            const est = await navigator.storage.estimate();
            used = ` · ${(est.usage / 1048576).toFixed(1)} MB ${L('مستخدمة من المتصفح', 'used by the browser')}`;
          }
          storageEl.textContent = L(`${count} كليب محفوظ على الجهاز${used}`, `${count} clip(s) stored on this device${used}`);
        } catch { storageEl.textContent = ''; }
      })();
    }

    const openTrim = root.querySelector('#vl-open-trim');
    if (openTrim) openTrim.addEventListener('click', () => { if (deps.openTrim) deps.openTrim(); });

    root.querySelector('#vl-file').addEventListener('change', async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      errorEl && (errorEl.textContent = '');
      note.textContent = L('بيقرأ الكليب…', 'reading the clip…');
      const meta = await readVideoMeta(file);
      if (!meta.ok) { note.textContent = L('الملف مش فيديو مقروء', 'not a readable video'); return; }
      const assetId = `vid-${Date.now().toString(36)}`;
      const saved = await saveVideoAsset(assetId, file, { name: file.name });
      if (!saved.ok) { note.textContent = L('مقدرتش أحفظ الكليب جوه البرنامج', 'could not store the clip'); return; }
      const still = await stillFromAsset(assetId, Math.min(0.5, meta.duration / 2), { width: meta.width, height: meta.height });
      const layer = store.addVideoLayer({
        assetId,
        w: meta.width || 640,
        h: meta.height || 360,
        duration: meta.duration,
        poster: still.ok ? still.dataUrl : null,
        name: file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 40) || 'فيديو'
      });
      note.textContent = L(`اتضاف كليب ${fmt(meta.duration)} · ${meta.width}×${meta.height}`, `clip added ${fmt(meta.duration)} · ${meta.width}×${meta.height}`);
      if (layer) refresh();
    });

    const play = root.querySelector('#vl-play');
    if (play) {
      const state = root.querySelector('#vl-state');
      play.addEventListener('click', async () => {
        const res = await store.toggleVideoPlayback(target.id);
        if (!res.ok) { state.textContent = L('مقدرتش أشغّله', 'could not play it'); return; }
        state.textContent = res.playing ? L('شغّال', 'playing') : L('واقف', 'paused');
      });
      store.bus.on('video:playing', (info) => {
        if (info && info.id === target.id && state) state.textContent = info.playing ? L('شغّال', 'playing') : L('واقف', 'paused');
      });
    }

    root.querySelectorAll('[data-vspeed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.setVideoFlags(target.id, { speed: Number(btn.dataset.vspeed) });
        root.querySelectorAll('[data-vspeed]').forEach((b) => b.classList.toggle('on', b === btn));
      });
    });
    const loopEl = root.querySelector('#vl-loop');
    const muteEl = root.querySelector('#vl-mute');
    if (loopEl) loopEl.addEventListener('change', () => store.setVideoFlags(target.id, { loop: loopEl.checked }));
    if (muteEl) muteEl.addEventListener('change', () => store.setVideoFlags(target.id, { muted: muteEl.checked }));

    const startEl = root.querySelector('#vl-start');
    const endEl = root.querySelector('#vl-end');
    if (startEl && endEl) {
      const startLabel = root.querySelector('#vl-start-label');
      const endLabel = root.querySelector('#vl-end-label');
      const pushTrim = () => {
        startLabel.textContent = fmt(startEl.value);
        endLabel.textContent = fmt(endEl.value);
        store.setVideoTrim(target.id, { trimStart: Number(startEl.value), trimEnd: Number(endEl.value) });
      };
      startEl.addEventListener('input', pushTrim);
      endEl.addEventListener('input', pushTrim);
    }

    const poster = root.querySelector('#vl-poster');
    if (poster) {
      poster.addEventListener('click', async () => {
        const still = await store.videoLayerStill(target.id);
        if (!still.ok) { errorEl.textContent = L('مقدرتش آخد الفريم', 'could not grab the frame'); return; }
        if (deps.addImageLayer) deps.addImageLayer(still.dataUrl, still.width, still.height);
        store.bus.emit('toast', 'vlFrameAdded');
      });
    }

    const scaleSel = root.querySelector('#vl-scale');
    const fpsSel = root.querySelector('#vl-fps');
    const runExport = async (kind) => {
      const scale = scaleSel ? Number(scaleSel.value) || 1 : 1;
      const fps = fpsSel ? Number(fpsSel.value) || 6 : 6;
      if (!wrap) return;
      errorEl.textContent = '';
      wrap.hidden = false;
      bar.style.width = '3%';
      progressNote.textContent = kind === 'gif' ? L('بياخد فريمات…', 'sampling frames…') : L('بيسجّل…', 'recording…');
      const out = kind === 'gif'
        ? await exportVideoClipGif(store, { fps, scale, onProgress: (p) => { bar.style.width = `${Math.max(3, Math.min(99, p.progress * 100))}%`; progressNote.textContent = L(`فريم ${p.frame || ''} من ${p.count || ''}`, `frame ${p.frame || ''} of ${p.count || ''}`); } })
        : await recordVideoClip(store, target, { scale, onProgress: (p) => { bar.style.width = `${Math.max(3, Math.min(99, p.progress * 100))}%`; progressNote.textContent = L(`بيسجّل… ${p.elapsed.toFixed(1)} ثا`, `recording… ${p.elapsed.toFixed(1)}s`); } });
      if (!out.ok) {
        wrap.hidden = true;
        errorEl.textContent = L('مقدرتش أصدّر الحركة — جرّب تاني', 'could not export the motion — try again');
        return;
      }
      const ext = kind === 'gif' ? 'gif' : (out.mime || '').includes('mp4') ? 'mp4' : 'webm';
      downloadBlob(out.blob, `${(store.doc.name || 'pixexls').replace(/\s+/g, '-')}-motion.${ext}`);
      bar.style.width = '100%';
      progressNote.textContent = L(`خلص · ${(out.bytes / 1024).toFixed(0)} كيلوبايت`, `done · ${(out.bytes / 1024).toFixed(0)} KB`);
    };
    const mp4Btn = root.querySelector('#vl-mp4');
    const gifBtn = root.querySelector('#vl-gif');
    if (mp4Btn) mp4Btn.addEventListener('click', () => runExport('video'));
    if (gifBtn) gifBtn.addEventListener('click', () => runExport('gif'));
    if (mp4Btn && !pickRecordMime()) {
      mp4Btn.disabled = true;
      errorEl.textContent = L('المتصفح ده مش بيسجّل فيديو — GIF شغال', 'this browser cannot record video — GIF still works');
    }
  }

  return { title: L('كليب فيديو', 'Video clip'), html, bind };
}
