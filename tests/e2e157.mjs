// Video layer E2E: a clip imported into the design shows and plays on the canvas, its trim and
// flags are saved with the project, the still exports carry one frame, and the motion export
// produces a real video and a real GIF.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const CLIP = process.env.CLIP || '/tmp/e2e156-clip.mp4';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile157-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(500);

// ---- import through the panel, with a real file on disk ----
await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('videoLayer');
  await new Promise((r) => setTimeout(r, 600));
});
const [fileInput] = await page.$$('#vl-file');
await fileInput.uploadFile(CLIP);
await page.waitForFunction(() => (window.__pixexls.store.doc.layers || []).some((l) => l.type === 'video'), { timeout: 20000 });
await wait(1500);

const imported = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => l.type === 'video');
  const vl = await import(new URL('js/engines/video-layer-engine.js', document.baseURI).href);
  await vl.videoElementFor(layer);
  const canvas = vl.videoFrameCanvas(layer);
  const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let ink = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i] > 12 || px[i + 1] > 12 || px[i + 2] > 12) ink += 1;
  return {
    type: layer.type, assetId: layer.assetId, trimEnd: layer.trimEnd, poster: !!layer.poster,
    w: layer.w, h: layer.h, ink, total: canvas.width * canvas.height,
    note: document.querySelector('#vl-note')?.textContent || ''
  };
});
check('الكليب اترفع واتعمل طبقة فيديو', imported.type === 'video' && !!imported.assetId && imported.trimEnd > 1, `${imported.trimEnd} ثا · ${imported.w}×${imported.h}`);
check('الفريم بيترسم فعلًا على الكانفس', imported.ink > imported.total * 0.2, `${imported.ink}/${imported.total} بكسل`);
check('البوستر اتعمل من الكليب', imported.poster === true, '');
check('اللوحة قالت مدة الكليب', /0:0\d/.test(imported.note), imported.note);

// ---- playback, flags, trim ----
const controls = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => l.type === 'video');
  const vl = await import(new URL('js/engines/video-layer-engine.js', document.baseURI).href);
  document.querySelector('#vl-play').click();
  await new Promise((r) => setTimeout(r, 500));
  const playing = vl.isPlaying(layer.id);
  const stateText = document.querySelector('#vl-state')?.textContent || '';
  const t = vl.videoFrameSource(layer)?.currentTime ?? -1;
  document.querySelector('#vl-play').click();
  await new Promise((r) => setTimeout(r, 200));
  const stopped = !vl.isPlaying(layer.id);
  // loop + mute through the panel
  const loopEl = document.querySelector('#vl-loop');
  loopEl.checked = false;
  loopEl.dispatchEvent(new Event('change'));
  const muteEl = document.querySelector('#vl-mute');
  muteEl.checked = false;
  muteEl.dispatchEvent(new Event('change'));
  const afterFlags = { loop: layer.loop, muted: layer.muted };
  // trim through the panel
  const startEl = document.querySelector('#vl-start');
  const endEl = document.querySelector('#vl-end');
  startEl.value = '0.4';
  endEl.value = '1.6';
  startEl.dispatchEvent(new Event('input'));
  endEl.dispatchEvent(new Event('input'));
  return { playing, stopped, t, stateText, afterFlags, trim: { start: layer.trimStart, end: layer.trimEnd } };
});
check('زر التشغيل بيشغّل الكليب فعلًا', controls.playing && controls.t > 0.1, `currentTime ${controls.t}`);
check('والإيقاف بيوقّفه', controls.stopped, '');
check('loop والكتم بيتغيروا من اللوحة', controls.afterFlags.loop === false && controls.afterFlags.muted === false, JSON.stringify(controls.afterFlags));
check('القص من/لفين بيتحفظ على الطبقة', Math.abs(controls.trim.start - 0.4) < 0.01 && Math.abs(controls.trim.end - 1.6) < 0.01, JSON.stringify(controls.trim));

// the trim sliders stay bound to the clip's length, so a shortened end can be extended again
const sliderMax = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('videoLayer');
  await new Promise((r) => setTimeout(r, 500));
  const end = document.querySelector('#vl-end');
  return { max: Number(end?.max || 0), value: Number(end?.value || 0), duration: window.__pixexls.store.doc.layers.find((l) => l.type === 'video')?.duration };
});
check('مسطرة النهاية بتفضل على طول الكليب (تقدر ترجّعها)', Math.abs(sliderMax.max - 2) < 0.05 && Math.abs(sliderMax.value - 1.6) < 0.05, `max ${sliderMax.max} · value ${sliderMax.value}`);

// ---- saved with the project ----
const roundTrip = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { modelDoc, validateDocument } = await import(new URL('js/engines/document-engine.js', document.baseURI).href);
  const snap = modelDoc(s.doc);
  const back = validateDocument(JSON.parse(JSON.stringify(snap)));
  const layer = back.layers.find((l) => l.type === 'video');
  return layer ? { type: layer.type, assetId: layer.assetId, trimStart: layer.trimStart, trimEnd: layer.trimEnd, loop: layer.loop, muted: layer.muted, poster: !!layer.poster } : null;
});
check('الطبقة بتتحفظ وتترجع مع المشروع', roundTrip && roundTrip.type === 'video' && roundTrip.assetId && roundTrip.trimEnd === 1.6 && roundTrip.loop === false, JSON.stringify(roundTrip));

// ---- still export carries one frame, motion export carries the movement ----
const exports = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => l.type === 'video');
  const { flatten } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const canvas = flatten(s.doc, { opaque: true, scale: 0.5 });
  const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let ink = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i] > 12 || px[i + 1] > 12 || px[i + 2] > 12) ink += 1;
  const vl = await import(new URL('js/engines/video-layer-engine.js', document.baseURI).href);
  const gif = await import(new URL('js/engines/gif-engine.js', document.baseURI).href);
  const motion = await vl.recordVideoClip(s, layer, {});
  const gifOut = await gif.exportVideoClipGif(s, { fps: 4 });
  const gifBytes = gifOut.ok ? new Uint8Array(await gifOut.blob.slice(0, 6).arrayBuffer()) : null;
  const gifHead = gifBytes ? String.fromCharCode(...gifBytes) : '';
  const trim = await import(new URL('js/engines/video-trim-engine.js', document.baseURI).href);
  const motionMeta = motion.ok ? await trim.readVideoMeta(motion.blob) : null;
  return {
    still: { ink, total: canvas.width * canvas.height },
    motion: motion.ok ? { bytes: motion.bytes, seconds: motion.seconds, mime: motion.mime, duration: motionMeta?.duration } : { reason: motion.reason },
    gif: gifOut.ok ? { bytes: gifOut.bytes, frames: gifOut.frames, head: gifHead } : { reason: gifOut.reason }
  };
});
check('التصدير العادي بياخد فريم واحد (الصورة فيها الكليب)', exports.still.ink > exports.still.total * 0.15, `${exports.still.ink}/${exports.still.total} بكسل`);
check('تصدير الحركة بيرجّع فيديو حقيقي بطول الجزء', exports.motion.bytes > 1000 && Math.abs(exports.motion.duration - 1.2) < 0.6, `${exports.motion.duration} ثا · ${exports.motion.bytes} بايت · ${exports.motion.mime}`);
check('تصدير الحركة GIF بيطلع GIF سليم بأكتر من فريم', exports.gif.head === 'GIF89a' && exports.gif.frames > 2, `${exports.gif.head} · ${exports.gif.frames} فريم · ${exports.gif.bytes} بايت`);

// ---- the panel says the still export has no motion ----
const honesty = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('videoLayer');
  await new Promise((r) => setTimeout(r, 600));
  const text = document.querySelector('.sheet')?.textContent || '';
  const st = await import(new URL('js/core/status.js', document.baseURI).href);
  return {
    says: text.includes('فريم واحد') && text.includes('GIF'),
    shipped: st.PHASE1_FEATURES.some((f) => f.id === 'video-layer'),
    notYet: st.NOT_YET.filter((x) => x.includes('كليب فيديو كطبقة'))
  };
});
check('اللوحة بتقول إن التصدير العادي فريم واحد والحركة من هنا', honesty.says, '');
const exportNote = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 600));
  const text = document.querySelector('.sheet')?.textContent || '';
  return { says: text.includes('فريم واحد') && text.includes('كليب فيديو في التصميم') };
});
check('وشيت التصدير نفسه بيحذر من طبقة الفيديو', exportNote.says, '');
check('البند في «الشغّال» مش في «لسه»', honesty.shipped && honesty.notYet.length === 0, `${honesty.shipped} · ${honesty.notYet.length}`);

// ---- export size and GIF rate are real options, and the panel shows what clips cost ----
const options = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const vl = await import(new URL('js/engines/video-layer-engine.js', document.baseURI).href);
  const gif = await import(new URL('js/engines/gif-engine.js', document.baseURI).href);
  const layer = s.doc.layers.find((l) => l.type === 'video') || s.addVideoLayer({ assetId: 'x', w: 320, h: 180, duration: 1 });
  const full = await vl.recordVideoClip(s, layer, { scale: 1 });
  const half = await vl.recordVideoClip(s, layer, { scale: 0.5 });
  const trim = await import(new URL('js/engines/video-trim-engine.js', document.baseURI).href);
  const fullMeta = full.ok ? await trim.readVideoMeta(full.blob) : null;
  const halfMeta = half.ok ? await trim.readVideoMeta(half.blob) : null;
  const gifFast = await gif.exportVideoClipGif(s, { fps: 10, scale: 0.5 });
  const gifSlow = await gif.exportVideoClipGif(s, { fps: 4, scale: 0.5 });
  window.__pixexls.ui.openSheet('videoLayer');
  await new Promise((r) => setTimeout(r, 900));
  return {
    fullW: fullMeta?.width || 0, halfW: halfMeta?.width || 0,
    fullBytes: full.ok ? full.bytes : 0, halfBytes: half.ok ? half.bytes : 0,
    gifFramesFast: gifFast.ok ? gifFast.frames : 0, gifFramesSlow: gifSlow.ok ? gifSlow.frames : 0,
    hasScale: !!document.querySelector('#vl-scale'), hasFps: !!document.querySelector('#vl-fps'),
    storage: document.querySelector('#vl-storage')?.textContent || ''
  };
});
check('حجم التصدير بيفرق فعلًا (نص الحجم = نص العرض)', options.fullW > options.halfW && options.halfW > 0, `${options.fullW}px → ${options.halfW}px`);
check('والصغير أخف في البايتات', options.halfBytes < options.fullBytes, `${options.fullBytes} → ${options.halfBytes} بايت`);
check('سرعة الـGIF بتغيّر عدد الفريمات', options.gifFramesFast > options.gifFramesSlow, `10fps=${options.gifFramesFast} · 4fps=${options.gifFramesSlow}`);
check('واللوحة فيها الخيارين وبتقول مساحة الكليبات', options.hasScale && options.hasFps && /كليب/.test(options.storage), options.storage.slice(0, 60));

// exporting motion must not change the layer's own settings
const restored = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const vl = await import(new URL('js/engines/video-layer-engine.js', document.baseURI).href);
  const layer = s.doc.layers.find((l) => l.type === 'video') || s.addVideoLayer({ assetId: 'x', w: 320, h: 180, duration: 1 });
  s.setVideoFlags(layer.id, { muted: false, loop: true });
  const el = await vl.videoElementFor(layer);
  await vl.recordVideoClip(s, layer, { scale: 0.35 });
  return { muted: el.muted, loop: el.loop, flagMuted: layer.muted, flagLoop: layer.loop };
});
check('تصدير الحركة مايغيّرش كتم/تكرار الطبقة', restored.muted === false && restored.loop === true && restored.flagMuted === false, JSON.stringify(restored));

// ---- deleting the layer frees its clip, and orphans get swept ----
const cleanup = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const vl = await import(new URL('js/engines/video-layer-engine.js', document.baseURI).href);
  const idbMod = await import(new URL('js/core/idb.js', document.baseURI).href);
  const layer = s.doc.layers.find((l) => l.type === 'video');
  const assetId = layer.assetId;
  const twin = s.addVideoLayer({ assetId, w: 320, h: 180, duration: 2, name: 'نسخة' });
  s.deleteLayer(layer.id);
  await new Promise((r) => setTimeout(r, 600));
  const afterFirstDelete = await idbMod.idb.video.get(assetId);
  s.deleteLayer(twin.id);
  await new Promise((r) => setTimeout(r, 600));
  const afterSecondDelete = await idbMod.idb.video.get(assetId);
  await s.sweepOrphanVideoAssets();
  const assetAfterSweep = await idbMod.idb.video.get(assetId);
  await vl.saveVideoAsset('orphan-1', new Blob([new Uint8Array([1, 2, 3])], { type: 'video/mp4' }), { name: 'orphan' });
  const beforeSweep = await idbMod.idb.video.get('orphan-1');
  const sweep = await s.sweepOrphanVideoAssets();
  const afterSweep = await idbMod.idb.video.get('orphan-1');
  // deleting a project also clears the clips nothing points at
  await vl.saveVideoAsset('orphan-2', new Blob([new Uint8Array([9])], { type: 'video/mp4' }), { name: 'o2' });
  await s.deleteProject('no-such-project');
  await new Promise((r) => setTimeout(r, 500));
  const orphanAfterDeleteProject = await idbMod.idb.video.get('orphan-2');
  return {
    orphanAfterDeleteProject: !!orphanAfterDeleteProject,
    keptWhileUsed: !!afterFirstDelete,
    keptAfterLast: !!afterSecondDelete,
    assetAfterSweep: !!assetAfterSweep,
    orphanBefore: !!beforeSweep,
    orphanAfter: !!afterSweep,
    swept: sweep.removed
  };
});
check('الكليب بيفضل بعد حذف الطبقة (عشان التراجع يرجّعها بكليبها)', cleanup.keptWhileUsed && cleanup.keptAfterLast, '');
check('والكنس هو اللي بيشيله بعد كده', !cleanup.assetAfterSweep, '');
check('وحذف مشروع بينضّف كليباته اليتيمة', cleanup.orphanAfterDeleteProject === false, '');
check('الكنس بيشيل الكليبات اليتيمة', cleanup.orphanBefore && !cleanup.orphanAfter && cleanup.swept >= 1, `اتشال ${cleanup.swept}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
