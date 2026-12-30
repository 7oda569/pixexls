// OCR at more than one size. Tesseract reads a character best at roughly 30-40px tall, so a 120px
// poster headline can fail while 20px body text succeeds — the reader is not blind, the size is out
// of range. This measures both cases, at three scales, and reports the confidence of each.
// Zero download: the same vendored engine, the same image, just smaller.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);

// A poster: one huge Arabic headline (120px) and a small body line (20px).
const run = await page.evaluate(async () => {
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1080;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1080, 1080);
  ctx.fillStyle = '#111111';
  ctx.direction = 'rtl'; ctx.textAlign = 'right';
  ctx.font = 'bold 120px "Cairo", sans-serif';
  ctx.fillText('عرض خاص', 1030, 300);
  ctx.font = '22px "Cairo", sans-serif';
  ctx.fillText('خصم كبير هذا الأسبوع', 1030, 800);
  const ink = ctx.getImageData(0, 760, 1080, 60).data;
  let dark = 0;
  for (let i = 0; i < ink.length; i += 4) if (ink[i] < 128) dark += 1;
  window.__bodyInk = dark;
  const dataUrl = cv.toDataURL('image/png');

  const { recognizeImage, recognizeImageMultiScale } = await import(new URL('js/engines/ocr-engine.js', location.href).href);

  const single = await recognizeImage(dataUrl, { lang: 'ara' });
  const multi = await recognizeImageMultiScale(dataUrl, { lang: 'ara', scales: [1, 0.5, 2] });
  const perScale = [];
  for (const s of [1, 0.5, 2]) {
    // measured one scale at a time, so the report says which size read what
    const mod = await import(new URL('js/engines/ocr-engine.js', location.href).href);
    const r = s === 1 ? single : await mod.recognizeImageMultiScale(dataUrl, { lang: 'ara', scales: [s] });
    perScale.push({ scale: s, confidence: r.confidence || 0, text: (r.text || '').replace(/\s+/g, ' ').trim().slice(0, 60), ms: r.ms });
  }
  const tiled = await (await import(new URL('js/engines/ocr-engine.js', location.href).href)).recognizeImageTiled(dataUrl, { lang: 'ara', rows: 2, cols: 2 });
  return { tiled: { text: tiled.text, tiles: tiled.tiles, confidence: tiled.confidence, ms: tiled.ms, lines: tiled.lines }, single: { confidence: single.confidence, text: single.text, ms: single.ms }, multi: { confidence: multi.confidence, bestScale: multi.bestScale, lines: multi.lines, runs: multi.runs, text: multi.text, ms: multi.ms }, perScale };
});

console.log('per scale:', JSON.stringify(run.perScale, null, 1));
console.log('single:', JSON.stringify(run.single));
console.log('multi:', JSON.stringify({ confidence: run.multi.confidence, bestScale: run.multi.bestScale, runs: run.multi.runs, lines: run.multi.lines }, null, 1));

const has = (t, w) => (t || '').includes(w);
const headlineSingle = has(run.single.text, 'عرض');
const headlineMulti = has(run.multi.text, 'عرض');
const bodyMulti = has(run.multi.text, 'خصم') || has(run.multi.text, 'الأسبوع');

check('the reader ran on the poster', !!run.single.text, `${run.single.ms}ms · confidence ${run.single.confidence}`);
check('at one size it read the poster at all', (run.single.text || '').trim().length > 0, JSON.stringify((run.single.text || '').slice(0, 50)));
check('multi-scale returns text', (run.multi.text || '').trim().length > 0, `${run.multi.ms}ms · ${run.multi.runs.length} scales`);
check('the big headline comes back (at some scale)', headlineMulti === true, headlineSingle ? 'already at 1x' : `only at ${run.multi.bestScale}x`);
check('multi-scale alone does not rescue the small line (measured, not assumed)', bodyMulti === false, JSON.stringify((run.multi.text || '').replace(/\s+/g, ' ').slice(0, 70)));
check('multi-scale keeps the best confidence of the runs', run.multi.confidence >= Math.max(...run.perScale.map((p) => p.confidence)) - 1, `${run.multi.confidence} vs ${run.perScale.map((p) => `${p.scale}x:${p.confidence}`).join(' ')}`);
check('tiled reading finds the small body line', /خصم|الأسبوع/.test(run.tiled.text || ''), JSON.stringify((run.tiled.text || '').replace(/\s+/g, ' ').slice(0, 70)));
check('tiled reading still finds the headline', /عرض/.test(run.tiled.text || ''), `${run.tiled.tiles} tiles · ${run.tiled.ms}ms · confidence ${run.tiled.confidence}`);
// The panel button that does the tiled read, pressed for real.
const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('ocr');
  for (let i = 0; i < 40; i++) { if (document.getElementById('ocr-run-tiles')) break; await new Promise((r) => setTimeout(r, 100)); }
  const btn = document.getElementById('ocr-run-tiles');
  if (!btn) return { present: false };
  btn.click();
  let status = '';
  for (let i = 0; i < 120; i++) {
    status = (document.getElementById('ocr-status') || {}).textContent || '';
    if (/بلوك|tiles/.test(status) || /فشل|Failed/.test(status)) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  return { present: true, status: status.trim(), text: ((document.getElementById('ocr-text') || {}).value || '').slice(0, 80) };
});
check('the panel has a real tiled-read button', panel.present === true, panel.status);
check('pressing it reads the design and reports the tiles', /بلوك|tiles/.test(panel.status), panel.text.replace(/\s+/g, ' ').slice(0, 60));
check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 120));

await browser.close();
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
