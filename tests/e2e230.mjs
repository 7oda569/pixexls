// Export that does not freeze the page, does not die in a hidden tab, and resumes after a reload.
// Measured with real input latency and a real ffprobe on the resumed file.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = '/tmp/pxmp4profile';

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: profile });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 860 });
const boot = async (p) => {
  await p.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
  await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
  await wait(700);
};
await boot(page);

// 1080x1080, eight 3 s frames = a 24 s timeline, 720 output frames at 30 fps: long enough that a
// reload lands in the middle of it.
const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(1080, 1080);
  store.updateLayer(store.addLayer('shape', { name: 'bg', shape: 'rect' }).id, { x: 0, y: 0, w: 1080, h: 1080, fill: '#1d2b45' }, { label: 'bg', coalesce: false });
  store.doc.frames = [];
  for (let i = 0; i < 8; i++) store.addFrame();
  store.frames().forEach((f) => { f.duration = 3000; });
  // a probe button: the input latency we measure is a real click on the page
  const b = document.createElement('button');
  b.id = 'e2e-probe'; b.textContent = 'probe';
  b.style.cssText = 'position:fixed;top:4px;left:4px;z-index:99999;padding:6px';
  document.body.appendChild(b);
  return { frames: store.frames().length, w: store.doc.width, h: store.doc.height };
});
check('٢٤ ثانية تايم لاين (٨ إطارات × ٣ ثواني)', setup.frames === 8 && setup.w === 1080, JSON.stringify(setup));

// Baseline: how fast does a click land with nothing running?
const clickLatency = async () => { const t = Date.now(); await page.click('#e2e-probe'); return Date.now() - t; };
const baseline = await clickLatency();
check('زمن استجابة الكليك قبل التصدير صغير', baseline < 200, `${baseline}ms`);

// Start the export without waiting for it, exactly like pressing MP4 does.
await page.evaluate(() => {
  const { store } = window.__pixexls;
  window.__mp4 = { done: 0, total: 0, finished: false, result: null };
  import(new URL('js/engines/mp4-engine.js', document.baseURI).href).then((eng) => eng.exportFramesMp4(store, {
    scale: 1,
    onProgress: (d, t) => { window.__mp4.done = d; window.__mp4.total = t; }
  })).then((r) => { window.__mp4.finished = true; window.__mp4.result = r.ok ? { ok: true, bytes: r.bytes, frames: r.frames, resumedFrom: r.resumedFrom } : r; });
});
// wait until rendering actually started
await page.waitForFunction(() => window.__mp4.done >= 3, { timeout: 60000 });

const during = [];
for (let i = 0; i < 3; i++) {
  const lat = await clickLatency();
  const prog = await page.evaluate(() => ({ done: window.__mp4.done, total: window.__mp4.total, finished: window.__mp4.finished }));
  during.push({ lat, ...prog });
  await wait(250);
}
const worstLat = Math.max(...during.map((d) => d.lat));
const progressing = during[during.length - 1].done > during[0].done;
check('الواجهة بتستجيب أثناء تصدير MP4', worstLat < 300, `أسوأ استجابة ${worstLat}ms (قبل: ${baseline}ms) · ${JSON.stringify(during.map((d) => `${d.done}/${d.total}`))}`);
check('التصدير بيتقدّم أثناء القياس', progressing, `${during[0].done} → ${during[during.length - 1].done}`);

// A second tab in front: the first page is now hidden, the export must keep its speed.
const page2 = await browser.newPage();
await page2.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
await page2.bringToFront();
const hiddenStart = await page.evaluate(() => ({ done: window.__mp4.done, hidden: document.hidden }));
await wait(1500);
const hiddenEnd = await page.evaluate(() => ({ done: window.__mp4.done, hidden: document.hidden, finished: window.__mp4.finished }));
check('الصفحة بقت مخفية فعلًا (تاب تاني قدام)', hiddenStart.hidden === true, `hidden=${hiddenStart.hidden}`);
check('التصدير بيكمّل وهو في تاب مخفي', hiddenEnd.done > hiddenStart.done, `${hiddenStart.done} → ${hiddenEnd.done} إطار في ١.٥ ثانية`);
await page2.close();
await page.bringToFront();

// Reload in the middle: the job has to be waiting when the page comes back.
const beforeReload = await page.evaluate(() => window.__mp4.done);
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(1200);
await page.evaluate(() => { window.__pixexls.shell.setBottomTab?.('timeline'); });
await wait(400);
const chip = await page.evaluate(() => {
  const b = document.querySelector('#tl-mp4-resume');
  return b ? { hidden: b.hidden, text: b.textContent.trim() } : null;
});
check('بعد الريلود فيه زرار «كمّل التصدير»', !!chip && chip.hidden === false, `${JSON.stringify(chip)} · كان عند ${beforeReload} إطار`);
await page.screenshot({ path: '/tmp/e2e230-resume.png' });

// Resume from the engine with the saved job: it must start after the frames already rendered.
const resumed = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const jobMod = await import(new URL('js/engines/export-job.js', document.baseURI).href);
  const eng = await import(new URL('js/engines/mp4-engine.js', document.baseURI).href);
  const ms = Math.round(store.frames().reduce((s, f) => s + Math.max(20, Number(f.duration) || 200), 0));
  const job = await jobMod.jobLatest({ timelineMs: ms });
  if (!job) return { ok: false, reason: 'noJob' };
  const frames = await jobMod.jobFrames(job.id);
  const r = await eng.exportFramesMp4(store, { scale: Number(job.params.scale) || 1, crf: Number(job.params.crf) || 26, resumeJob: job });
  if (r.ok) window.__resumeMeta = { persisted: r.persisted, resumedFrom: r.resumedFrom, jobError: r.jobError };
  if (!r.ok) return { ok: false, reason: r.reason, message: r.message || '' };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { ok: true, b64: btoa(bin), bytes: r.bytes, frames: r.frames, resumedFrom: r.resumedFrom, saved: frames.length, jobError: r.jobError || '', persisted: r.persisted };
});
if (!resumed.ok) {
  check('كمّل التصدير من النقطة اللي وقف عندها', false, `${resumed.reason} ${resumed.message || ''}`.slice(0, 140));
} else {
  check('كمّل التصدير من النقطة اللي وقف عندها', resumed.resumedFrom > 0 && resumed.saved > 0, `بدأ من إطار ${resumed.resumedFrom} · ${resumed.saved} إطار محفوظ · ${resumed.frames} إجمالي · checkpoint خطأ: ${resumed.jobError || 'مفيش'}`);
  fs.writeFileSync('/tmp/e2e230.mp4', Buffer.from(resumed.b64, 'base64'));
  const meta = JSON.parse(execFileSync('/opt/instinct/media/bin/ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,width,height,nb_frames', '-of', 'json', '/tmp/e2e230.mp4']).toString());
  const dur = Number(meta.format.duration);
  check('الملف المكمّل MP4 سليم وطوله ٢٤ ثانية', meta.streams[0].codec_name === 'h264' && Math.abs(dur - 24) < 1.6, `${dur.toFixed(2)}s · ${meta.streams[0].width}×${meta.streams[0].height} · ${(resumed.bytes / 1024).toFixed(0)} KB`);
  const leftover = await page.evaluate(async () => {
    const jobMod = await import(new URL('js/engines/export-job.js', document.baseURI).href);
    return !!(await jobMod.jobLatest({ timelineMs: 24000 }));
  });
  check('الوظيفة اتمسحت بعد النجاح (مفيش زرار كمّل عالق)', leftover === false, `jobLatest=${leftover}`);
}

// WebP: the number that was unacceptable was the freeze, so measure the longest main-thread gap.
const enc = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  // A real design, not a flat rectangle: gradient background, several shapes, text and a shadow.
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(1080, 1080);
  store.doc.background = 'gradient';
  for (let i = 0; i < 4; i++) {
    const l = store.addLayer('shape', { name: `s${i}`, shape: i % 2 ? 'circle' : 'rect' });
    store.updateLayer(l.id, { x: 80 + i * 180, y: 120 + i * 90, w: 320, h: 260, fill: ['#e2603a', '#2b6cb0', '#f0c040', '#4fd1c5'][i] }, { label: `s${i}`, coalesce: false });
  }
  const t = store.addLayer('text', { name: 'txt' });
  store.updateLayer(t.id, { x: 90, y: 700, w: 900, h: 220, text: 'بيكسلز — معاينة التصدير 1080', fontSize: 92, fill: '#ffffff' }, { label: 'txt', coalesce: false });
  const { exportImage } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const measure = async (fmt, q) => {
    const gaps = []; let last = performance.now();
    const iv = setInterval(() => { const n = performance.now(); gaps.push(n - last); last = n; }, 8);
    const t0 = performance.now();
    const img = await exportImage(store.doc, fmt, q, { scale: 1 });
    const total = performance.now() - t0;
    clearInterval(iv);
    return { total, maxGap: Math.max(...gaps, 0), bytes: img.blob.size, type: img.blob.type };
  };
  const png = await measure('png');
  const jpg = await measure('jpg', 0.92);
  const webp = await measure('webp', 0.92);
  const webp85 = await measure('webp', 0.85);
  return { png, jpg, webp, webp85, layers: store.doc.layers.length };
});
check('WebP مش بيجمّد الواجهة (أطول توقف < ٦٠ms)', enc.webp.maxGap < 60, `تصميم حقيقي ${enc.layers} طبقات 1080²: WebP ${enc.webp.total.toFixed(0)}ms/${(enc.webp.bytes / 1024).toFixed(1)}KB · PNG ${enc.png.total.toFixed(0)}ms/${(enc.png.bytes / 1024).toFixed(1)}KB · JPG ${enc.jpg.total.toFixed(0)}ms · أطول توقف ${enc.webp.maxGap.toFixed(0)}ms`);
check('WebP بجودة ٠٫٨٥ أسرع/أصغر', enc.webp85.bytes <= enc.webp.bytes, `${enc.webp85.total.toFixed(0)}ms · ${(enc.webp85.bytes / 1024).toFixed(1)}KB مقابل ${enc.webp.total.toFixed(0)}ms · ${(enc.webp.bytes / 1024).toFixed(1)}KB`);

if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
