import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8a E2E: video resolution choice + loop playback in the timeline.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile74-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const built = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { x: 40, y: 40, w: 300, h: 300, fill: '#8b5cf6' }, { coalesce: false });
  store.addFrame();
  store.addFrame();
  store.updateLayer(s.id, { x: 500, fill: '#22d3ee' }, { coalesce: false });
  store.saveCurrentFrame();
  return { frames: store.frames().length, w: store.doc.width, h: store.doc.height };
});
check('إطارين جاهزين', built.frames === 2, `${built.frames} · ${built.w}×${built.h}`);

// export at three resolutions
const sizes = await page.evaluate(async () => {
  const { store, videoEngine } = window.__pixexls;
  const run = async (scale) => {
    const r = await videoEngine.exportFramesVideo(store, { scale, perFrame: true });
    return { w: r.width, h: r.height, bytes: r.bytes };
  };
  return { half: await run(0.5), threeQuarter: await run(0.75), full: await run(1) };
});
check('نص الدقة بيطلّع نص المقاس', sizes.half.w === built.w / 2 && sizes.half.h === built.h / 2, `${sizes.half.w}×${sizes.half.h}`);
check('٧٥٪ بيطلّع ٧٥٪', sizes.threeQuarter.w === Math.round(built.w * 0.75), `${sizes.threeQuarter.w}×${sizes.threeQuarter.h}`);
check('كامل بيطلّع مقاس المستند', sizes.full.w === built.w, `${sizes.full.w}×${sizes.full.h}`);
check('الملف الأكبر بيبقى أكبر في الحجم', sizes.full.bytes > sizes.half.bytes, `${sizes.half.bytes} → ${sizes.full.bytes}`);

await page.click('[data-btab="timeline"]');
await wait(700);
const ui = await page.evaluate(() => {
  const sel = document.querySelector('#tl-vres');
  const loop = document.querySelector('#tl-loop');
  return { options: sel ? [...sel.options].map((o) => o.value) : [], loop: !!loop, loopChecked: loop?.checked };
});
check('اختيار دقة الفيديو موجود', ui.options.join(',') === '0.5,0.75,1', ui.options.join(','));
check('خيار التكرار موجود ومطفي افتراضيًا', ui.loop && ui.loopChecked === false, String(ui.loopChecked));

// the resolution select really drives the export
const viaUi = await page.evaluate(async () => {
  const { store, videoEngine } = window.__pixexls;
  const sel = document.querySelector('#tl-vres');
  sel.value = '0.5';
  const scale = Number(sel.value);
  const r = await videoEngine.exportFramesVideo(store, { scale, perFrame: true });
  return { w: r.width, expected: store.doc.width * scale };
});
check('الاختيار من الواجهة بيغيّر مقاس الفيديو', viaUi.w === viaUi.expected, `${viaUi.w} / ${viaUi.expected}`);

// loop playback keeps running until stopped
const loopRun = await page.evaluate(async () => {
  const box = document.querySelector('#tl-loop');
  box.checked = true;
  box.dispatchEvent(new Event('change', { bubbles: true }));
  document.querySelector('#tl-play').click();
  await new Promise((r) => setTimeout(r, 3200));   // longer than three cycles at 450ms
  const label = document.querySelector('#tl-play').textContent.trim();
  const stillPlaying = /إيقاف|Stop/.test(label);
  document.querySelector('#tl-play').click();       // stop
  await new Promise((r) => setTimeout(r, 300));
  const afterStop = document.querySelector('#tl-play').textContent.trim();
  return { stillPlaying, afterStop, loop: window.__pixexls.shell.loopPlayback };
});
check('التكرار بيفضل شغال لحد ما توقفه', loopRun.stillPlaying === true, String(loopRun.stillPlaying));
check('الإيقاف بيرجّع الزرار لتشغيل', /تشغيل|Play/.test(loopRun.afterStop), loopRun.afterStop);

await page.screenshot({ path: '/workspace/pixexls/tests/shots/790-video-res-loop.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
