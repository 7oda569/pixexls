// Two things the user feels, measured: the progress line while a cold read runs, and whether the
// words the reader found are good enough to measure the design on. Both go through the panel's own
// button — a real press, a real status line, real numbers.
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

// A flat poster as an image layer: a headline and two body lines, the case the metrics care about.
const setup = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 1080; s.doc.height = 1080;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1080;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1080, 1080);
  ctx.fillStyle = '#111111'; ctx.direction = 'rtl'; ctx.textAlign = 'right';
  ctx.font = 'bold 120px "Cairo", sans-serif';
  ctx.fillText('عرض خاص', 1030, 300);
  ctx.font = '24px "Cairo", sans-serif';
  ctx.fillText('خصم كبير هذا الأسبوع', 1030, 700);
  ctx.fillText('اطلب من التطبيق', 1030, 780);
  s.addImageLayer(cv.toDataURL('image/png'), 1080, 1080, 'poster');
  return { layers: s.doc.layers.length };
});
check('a flat poster is on the canvas', setup.layers === 1, `${setup.layers} layer`);

// Open the OCR panel and press the tiled read, sampling the status line while it runs.
const run = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('ocr');
  for (let i = 0; i < 40; i++) { if (document.getElementById('ocr-run-tiles')) break; await new Promise((r) => setTimeout(r, 100)); }
  const btn = document.getElementById('ocr-run-tiles');
  if (!btn) return { present: false };
  const seen = [];
  const t0 = performance.now();
  btn.click();
  let status = '';
  for (let i = 0; i < 200; i++) {
    status = (document.getElementById('ocr-status') || {}).textContent || '';
    if (status && seen[seen.length - 1] !== status) seen.push(status);
    if (/سطر مقاس|measured lines/.test(status)) break;
    if (/فشل|Failed/.test(status)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const ms = Math.round(performance.now() - t0);
  return {
    present: true, seen, finalStatus: status, ms,
    text: ((document.getElementById('ocr-text') || {}).value || '').slice(0, 120),
    progressed: seen.some((s) => /بلوك \d|tile \d/.test(s)),
    measured: /سطر مقاس|measured lines/.test(status),
  };
});
check('the panel has the tiled read button', run.present === true);
check('a progress line appears before the read finishes', run.progressed === true, run.seen.slice(0, 3).join(' → ').slice(0, 120));
check('the progress line names the block being read', run.seen.some((s) => /بلوك\s*\d|tile\s*\d/.test(s)) === true, (run.seen.find((s) => /بلوك\s*\d|tile\s*\d/.test(s)) || '').slice(0, 60));
check('the read finished and wrote text', (run.text || '').trim().length > 5, JSON.stringify(run.text.replace(/\s+/g, ' ').slice(0, 70)));
// The exact text, character for character: a designer copies this and uses it, so one stray fragment
// at the top ("ناص", half of the headline, read at 95% confidence from a crop edge) ruins the result.
const exact = await page.evaluate(async () => {
  const { recognizeImageTiled } = await import(new URL('js/engines/ocr-engine.js', location.href).href);
  const s = window.__pixexls.store;
  const cv = document.createElement('canvas');
  cv.width = s.doc.width; cv.height = s.doc.height;
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', location.href).href);
  renderDocument(s.doc, cv.getContext('2d'), { scale: 1, withBackground: true });
  const r = await recognizeImageTiled(cv.toDataURL('image/png'), { lang: 'ara', rows: 2, cols: 2 });
  return { text: r.text, lines: r.lines.map((l) => l.text), dropped: r.droppedEdges, words: (r.words || []).length, ms: r.ms };
});
console.log('exact text:', JSON.stringify(exact));
check('the extracted text is exactly the three lines on the poster', JSON.stringify(exact.lines) === JSON.stringify(['عرض خاص', 'خصم كبير هذا الأسبوع', 'اطلب من التطبيق']), JSON.stringify(exact.lines));
check('no fragment words survive from the crop edges', exact.dropped >= 1, `${exact.dropped} dropped · ${exact.words} words · ${exact.ms}ms`);
check('the result carries a real measurement from the line boxes', run.measured === true, run.finalStatus.slice(0, 110));

// The numbers behind that line: line boxes → the design metrics, on the same document.
const numbers = await page.evaluate(async () => {
  const { lineBoxes, measureFlat } = await import(new URL('js/engines/design-metrics.js', location.href).href);
  const { recognizeImageTiled } = await import(new URL('js/engines/ocr-engine.js', location.href).href);
  const s = window.__pixexls.store;
  const cv = document.createElement('canvas');
  cv.width = s.doc.width; cv.height = s.doc.height;
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', location.href).href);
  renderDocument(s.doc, cv.getContext('2d'), { scale: 1, withBackground: true });
  const ocr = await recognizeImageTiled(cv.toDataURL('image/png'), { lang: 'ara', rows: 2, cols: 2 });
  const boxes = lineBoxes(ocr.words || []);
  const rep = boxes.length ? measureFlat({ width: cv.width, height: cv.height, boxes }) : null;
  return {
    words: (ocr.words || []).length, boxes: boxes.length,
    verdict: rep && rep.verdict, warnings: rep && rep.warnings,
    metrics: rep ? rep.metrics.map((m) => ({ id: m.id, value: Math.round((m.value || 0) * 100) / 100, state: m.state })).slice(0, 8) : [],
    boxSample: boxes.slice(0, 3).map((b) => ({ text: b.text.slice(0, 14), x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) })),
  };
});
console.log('numbers:', JSON.stringify(numbers, null, 1));
check('the reader returned word boxes', numbers.words >= 3, `${numbers.words} words`);
check('words became real line boxes', numbers.boxes >= 2, `${numbers.boxes} lines · ${JSON.stringify(numbers.boxSamples || numbers.boxSample)}`);
check('the design measured from those boxes', !!numbers.verdict && numbers.metrics.length >= 4, `${numbers.verdict} · ${numbers.warnings} warnings · ${numbers.metrics.length} metrics`);

// The result line must be reachable without scrolling: above the buttons, inside the viewport.
const layout = await page.evaluate(() => {
  const st = document.getElementById('ocr-status');
  const firstBtn = document.querySelector('#sheet-body button');
  if (!st || !firstBtn) return null;
  const s = st.getBoundingClientRect(), b = firstBtn.getBoundingClientRect();
  return { statusBottom: Math.round(s.bottom), buttonTop: Math.round(b.top), inViewport: s.top >= 0 && s.bottom <= innerHeight, status: st.textContent.trim().slice(0, 40) };
});
check('the result line sits above the buttons', layout && layout.statusBottom <= layout.buttonTop, layout ? `${layout.statusBottom} ≤ ${layout.buttonTop}` : 'no layout');
check('the result line is on screen without scrolling', layout && layout.inViewport === true, layout ? layout.status : '');

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 140));

await browser.close();
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
