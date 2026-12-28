// Video clip import + cut E2E: a real clip goes in, a real shorter clip comes out, and the panel
// says how long the cut will take before it starts.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const CLIP = process.env.CLIP || '/tmp/e2e156-clip.mp4';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile156-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(500);

const engine = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/video-trim-engine.js', document.baseURI).href);
  const canvas = document.createElement('canvas');
  canvas.width = 240; canvas.height = 140;
  const ctx = canvas.getContext('2d');
  const mime = m.pickVideoMime();
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.start(100);
  const t0 = performance.now();
  await new Promise((resolve) => {
    const draw = () => {
      ctx.fillStyle = `hsl(${(performance.now() - t0) / 8 % 360} 80% 50%)`;
      ctx.fillRect(0, 0, 240, 140);
      if (performance.now() - t0 < 1500) requestAnimationFrame(draw); else resolve();
    };
    draw();
  });
  rec.stop();
  await new Promise((r) => { rec.onstop = r; });
  const source = new Blob(chunks, { type: mime });
  const meta = await m.readVideoMeta(source);
  const ticks = [];
  const cut = await m.trimVideo(source, { start: 0.2, end: 0.9, onProgress: (p) => ticks.push(p.progress) });
  const cutMeta = cut.ok ? await m.readVideoMeta(cut.blob) : null;
  const still = await m.frameAt(source, 0.5);
  return {
    mime,
    source: { bytes: source.size, duration: meta.duration, w: meta.width, h: meta.height },
    cut: cut.ok ? { bytes: cut.bytes, ms: cut.ms, range: cut.range, duration: cutMeta?.duration } : { reason: cut.reason, detail: cut.detail },
    ticks: ticks.length,
    still: still.ok ? { w: still.width, h: still.height, len: still.dataUrl.length } : still.reason,
    clamp: {
      flipped: m.clampRange(5, 2, 10),
      over: m.clampRange(-3, 99, 8),
      normal: m.clampRange(1.234, 2.345, 10)
    },
    time: [m.formatTime(0), m.formatTime(75.4), m.formatTime(9.05)]
  };
});
check('المتصفح بيسجّل فيديو', !!engine.mime, engine.mime);
check('الكليب المصدر بيتقرأ (مدة/مقاس)', engine.source.duration > 1 && engine.source.w === 240, `${engine.source.duration} ثا · ${engine.source.w}×${engine.source.h}`);
check('القص بيرجّع كليب أقصر فعلاً', engine.cut.bytes > 0 && Math.abs(engine.cut.duration - 0.7) < 0.25, `${engine.cut.duration} ثا من 0.7 · ${engine.cut.bytes} بايت · ${engine.cut.ms} مللي`);
check('القص بيبلّغ تقدّم حقيقي', engine.ticks > 5, `${engine.ticks} تحديث`);
check('الفريم بيتسحب كصورة', engine.still.w === 240 && engine.still.len > 500, `${engine.still.w}×${engine.still.h}`);
check('لو النهاية قبل البداية بيتصلّح', engine.clamp.flipped.start === 5 && engine.clamp.flipped.end === 5.1, JSON.stringify(engine.clamp.flipped));
check('الحدود بتتقصّ على مدة الكليب', engine.clamp.over.start === 0 && engine.clamp.over.end === 8, JSON.stringify(engine.clamp.over));
check('الأرقام بتتقرب لرقمين', engine.clamp.normal.length === 1.11, String(engine.clamp.normal.length));
check('تنسيق الوقت مظبوط', engine.time.join(' | ') === '0:00.0 | 1:15.4 | 0:09.1', engine.time.join(' | '));

// ---- the panel, with a real file on disk ----
const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('videoTrim');
  await new Promise((r) => setTimeout(r, 600));
  return {
    hasFile: !!document.querySelector('#vt-file'),
    hasStart: !!document.querySelector('#vt-start'),
    hasEnd: !!document.querySelector('#vt-end'),
    hasCut: !!document.querySelector('#vt-cut'),
    hasBar: !!document.querySelector('#vt-progress'),
    hasResult: !!document.querySelector('#vt-result'),
    menu: (() => {
      try { window.__pixexls.ui.openSheet('menu'); } catch { /* menu sheet optional */ }
      const txt = document.querySelector('.sheet')?.textContent || '';
      return txt.includes('قص كليب فيديو') && txt.includes('تبديل وش');
    })()
  };
});
check('الشيت فيه اختيار ملف ومكان القص وزر القص', panel.hasFile && panel.hasStart && panel.hasEnd && panel.hasCut, '');
check('فيه شريط تقدّم ومساحة نتيجة', panel.hasBar && panel.hasResult, '');
check('والبند موجود في القائمة', panel.menu, '');

await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('videoTrim');
  await new Promise((r) => setTimeout(r, 500));
});
const [fileInput] = await page.$$('#vt-file');
await fileInput.uploadFile(CLIP);
await wait(1400);
const metaText = await page.evaluate(() => ({
  meta: document.querySelector('#vt-meta')?.textContent || '',
  rangeHidden: document.querySelector('#vt-range')?.hidden,
  length: document.querySelector('#vt-length')?.textContent || ''
}));
check('الملف الحقيقي بيتقرأ في الشيت', /0:0\d/.test(metaText.meta) && metaText.rangeHidden === false, metaText.meta);

const cutUi = await page.evaluate(async () => {
  const start = document.querySelector('#vt-start');
  const end = document.querySelector('#vt-end');
  start.value = '0.3';
  end.value = '1.0';
  start.dispatchEvent(new Event('input'));
  end.dispatchEvent(new Event('input'));
  document.querySelector('#vt-cut').click();
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (!document.querySelector('#vt-result')?.hidden) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const out = document.querySelector('#vt-out');
  return {
    visible: !document.querySelector('#vt-result')?.hidden,
    outMeta: document.querySelector('#vt-out-meta')?.textContent || '',
    status: document.querySelector('#vt-status')?.textContent || '',
    barWidth: document.querySelector('#vt-progress')?.style.width || '',
    src: (out?.src || '').slice(0, 5),
    error: document.querySelector('#vt-error')?.textContent || ''
  };
});
check('القص من الشيت بيطلع نتيجة', cutUi.visible && cutUi.src === 'blob:', `${cutUi.outMeta} · ${cutUi.error}`);
check('والنتيجة بتقول الطول والحجم والصيغة', /ثانية/.test(cutUi.outMeta) && /كيلوبايت/.test(cutUi.outMeta), cutUi.outMeta);
check('والشريط وصل ١٠٠٪', cutUi.barWidth === '100%', cutUi.barWidth);

const stillUi = await page.evaluate(async () => {
  const before = window.__pixexls.store.doc.layers.length;
  document.querySelector('#vt-still').click();
  await new Promise((r) => setTimeout(r, 1500));
  return { before, after: window.__pixexls.store.doc.layers.length };
});
check('«حطّ الفريم كصورة» بيضيف طبقة', stillUi.after === stillUi.before + 1, `${stillUi.before} → ${stillUi.after}`);

const asLayer = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const before = (s.doc.layers || []).filter((l) => l.type === 'video').length;
  document.querySelector('#vt-as-layer').click();
  await new Promise((r) => setTimeout(r, 1800));
  const videos = (s.doc.layers || []).filter((l) => l.type === 'video');
  const layer = videos[videos.length - 1];
  return { before, after: videos.length, duration: layer?.duration || 0, poster: !!layer?.poster, assetId: layer?.assetId || '' };
});
check('القص بيروح للتصميم كطبقة فيديو بضغطة', asLayer.after === asLayer.before + 1 && !!asLayer.assetId, `${asLayer.before} -> ${asLayer.after}`);
check('وطول الطبقة هو طول الجزء المقصوص', Math.abs(asLayer.duration - 0.7) < 0.25, `${asLayer.duration} ثا`);
check('والبوستر اتعمل للطبقة الجديدة', asLayer.poster === true, '');

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
