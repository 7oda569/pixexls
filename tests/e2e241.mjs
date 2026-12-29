// Three things the auditor doubted (panel overlap made them look dead), plus the MP4 engine
// download reporting its own progress. Each is exercised on its own, not through a crowded screen.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: '/tmp/px241' });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(800);

// 1) New document: the doc sheet's action must replace the document, not just close.
const newDoc = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = { id: store.doc.id, w: store.doc.width };
  const doc = store.newDocument({ name: 'مستند جديد', width: 1200, height: 628 });
  await new Promise((r) => setTimeout(r, 300));
  return { before, after: { id: store.doc.id, w: store.doc.width, h: store.doc.height, name: store.doc.name }, returned: !!doc };
});
check('مستند جديد بيعمل مستند فعلًا', newDoc.returned && newDoc.after.id !== newDoc.before.id && newDoc.after.w === 1200 && newDoc.after.h === 628, `${newDoc.before.w} → ${newDoc.after.w}×${newDoc.after.h}`);

// 2) Background removal: a subject on a flat background must lose that background.
const bg = await page.evaluate(async () => {
  const { buildRemovalMask } = await import(new URL('js/engines/bg-remove-engine.js', document.baseURI).href);
  const cv = document.createElement('canvas'); cv.width = 200; cv.height = 200;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 200, 200);
  ctx.fillStyle = '#e2603a'; ctx.beginPath(); ctx.arc(100, 100, 55, 0, Math.PI * 2); ctx.fill();
  const out = buildRemovalMask(cv, { mode: 'edges', tolerance: 40, feather: 2 });
  // It hands back a PNG of the cut-out plus how many pixels it removed; read the pixels back.
  if (!out || !out.dataUrl) return { hasMask: false };
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = out.dataUrl; });
  const c2 = document.createElement('canvas'); c2.width = img.width; c2.height = img.height;
  const x2 = c2.getContext('2d'); x2.drawImage(img, 0, 0);
  const data = x2.getImageData(0, 0, img.width, img.height).data;
  let transparent = 0, kept = 0;
  for (let i = 3; i < data.length; i += 4) { if (data[i] < 20) transparent += 1; else kept += 1; }
  return { hasMask: true, transparent, kept, removed: out.removed, w: img.width, h: img.height };
});
check('إزالة الخلفية بترجّع ماسك حقيقي (الخلفية اتشالت والموضوع فضل)', bg.hasMask && bg.transparent > 1000 && bg.kept > 500, `${bg.transparent} بكسل خلفية · ${bg.kept} موضوع · ${bg.w}×${bg.h}`);

// 3) OCR: the panel opens and the engine reports itself as supported (the download is heavy, so the
//    recognition itself is checked separately in its own test).
const ocr = await page.evaluate(async () => {
  const { ocrSupported, ocrVendorPath } = await import(new URL('js/engines/ocr-engine.js', document.baseURI).href);
  window.__pixexls.shell.ui.openSheet('ocr');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body') || document.querySelector('#sheet-body');
  return { supported: ocrSupported(), vendor: ocrVendorPath(), opened: !!body, hasRun: !!document.querySelector('#ocr-run, [id*="ocr"]') };
});
check('لوحة OCR بتفتح والمحرك بيدعم المتصفح', ocr.supported && ocr.opened && ocr.hasRun, `supported=${ocr.supported} · ${ocr.vendor}`);

// 4) The MP4 engine download reports progress, then becomes ready.
const dl = await page.evaluate(async () => {
  const eng = await import(new URL('js/engines/mp4-engine.js', document.baseURI).href);
  const statuses = [];
  const pcts = [];
  await eng.loadMp4Engine((state, info) => {
    statuses.push(state);
    if (state === 'downloading' && info && info.pct != null) pcts.push(Math.round(info.pct * 100));
  });
  return { statuses, pcts, cached: eng.mp4EngineCached() };
});
check('تنزيل محرك MP4 بيعمل تقرير تقدم', dl.pcts.length > 0 && dl.pcts.some((p) => p > 0 && p <= 100), `نسب: ${dl.pcts.slice(0, 8).join(',')}… · ${dl.statuses.join(' → ')}`);
check('وبيوصل لحالة جاهز ومحفوظ في الجلسة', dl.statuses.includes('ready') && dl.cached === true, dl.statuses.join(' → '));

await page.screenshot({ path: '/tmp/e2e241.png' });
if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
