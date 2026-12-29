// Reviewer round on 0.147.0: the backdrop is never proposed for alignment, the mask message belongs
// to its layer, and the empty review panel names the real menu path.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await page.setViewport({ width: 390, height: 844, isMobile: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(600);

// A tall artboard with a 1080x1080 backdrop on it (the case the reviewer hit), plus three squares.
const align = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  store.newDocument?.({ name: 'review-case', width: 1080, height: 1920, background: 'transparent' });
  await new Promise((r) => setTimeout(r, 300));
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1080;
  const g = cv.getContext('2d'); g.fillStyle = '#101820'; g.fillRect(0, 0, 1080, 1080);
  store.addImageLayer(cv.toDataURL('image/png'), 1080, 1080, 'Background');
  const bgId = store.doc.layers[store.doc.layers.length - 1].id;
  store.updateLayer(bgId, { x: 0, y: 0 }, { commit: false });
  const mk = (n, x, y) => {
    const c2 = document.createElement('canvas'); c2.width = 120; c2.height = 120;
    const g2 = c2.getContext('2d'); g2.fillStyle = '#7c3aed'; g2.fillRect(0, 0, 120, 120);
    store.addImageLayer(c2.toDataURL('image/png'), 120, 120, n);
    const l = store.doc.layers[store.doc.layers.length - 1];
    store.updateLayer(l.id, { x, y }, { commit: false });
    return l.id;
  };
  mk('a', 100, 1200); mk('b', 100, 1400); mk('c', 104, 1600);
  store.commit('case');
  await new Promise((r) => setTimeout(r, 250));
  const { alignmentSuggestion } = await import(new URL('js/engines/assistant-engine.js', location.href).href);
  const sug = alignmentSuggestion(store.doc);
  return { bgId, ids: (sug?.changes || []).map((c) => c.layerId), count: (sug?.changes || []).length, hasBg: (sug?.changes || []).some((c) => c.layerId === bgId) };
});
check('الخلفية مش داخلة في اقتراح المحاذاة', align.hasBg === false, JSON.stringify({ count: align.count }));
check('بس العناصر الحقيقية داخلة', align.count >= 1, JSON.stringify(align.ids));

// The mask message is per layer: run on one layer, then open a different one.
const maskMsg = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const first = store.active;
  const c1 = document.createElement('canvas'); c1.width = 320; c1.height = 320;
  const g1 = c1.getContext('2d'); g1.fillStyle = '#fff'; g1.fillRect(0, 0, 320, 320);
  g1.fillStyle = '#c02020'; g1.beginPath(); g1.arc(160, 160, 100, 0, Math.PI * 2); g1.fill();
  store.addImageLayer(c1.toDataURL('image/png'), 320, 320, 'run-layer');
  await new Promise((r) => setTimeout(r, 300));
  await window.__pixexls.shell.ui.openSheet('mask');
  await new Promise((r) => setTimeout(r, 400));
  document.querySelector('#bg-model').click();
  await new Promise((r) => setTimeout(r, 9000));
  const afterRun = document.querySelector('#bg-model-state')?.textContent?.trim() || '';
  // A different image layer with no mask, opened fresh.
  const c2 = document.createElement('canvas'); c2.width = 200; c2.height = 200;
  const g2 = c2.getContext('2d'); g2.fillStyle = '#123'; g2.fillRect(0, 0, 200, 200);
  store.addImageLayer(c2.toDataURL('image/png'), 200, 200, 'other-layer');
  await new Promise((r) => setTimeout(r, 300));
  store.bus.emit('layer:selected');
  await window.__pixexls.shell.ui.openSheet('mask');
  await new Promise((r) => setTimeout(r, 500));
  const otherLayerState = document.querySelector('#bg-model-state')?.textContent?.trim() || '';
  return { afterRun, otherLayerState };
});
check('رسالة الإزالة بتظهر على الطبقة اللي اشتغلت', /اتشالت|مشتغلش/.test(maskMsg.afterRun), maskMsg.afterRun);
check('ومش بتظهر على طبقة تانية', maskMsg.otherLayerState === '', JSON.stringify(maskMsg.otherLayerState));

const emptyText = await page.evaluate(async () => {
  window.__pixexls.store.clearStagedEdits();
  await window.__pixexls.shell.ui.openSheet('review');
  await new Promise((r) => setTimeout(r, 500));
  return document.querySelector('.sheet-body')?.textContent || '';
});
check('نص الحالة الفاضية بيقول المسار الصح', emptyText.includes('AI') && emptyText.includes('المساعد (أوامر)'), emptyText.replace(/\s+/g, ' ').slice(0, 120));
check('ومفيش مسار غلط', !emptyText.includes('مساعد التحليل'), 'ok');

const note = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('mask');
  await new Promise((r) => setTimeout(r, 400));
  return document.querySelector('#bg-model-group .small-note')?.textContent?.trim() || '';
});
check('وصف الإزالة بيقول إن الحواف الرفيعة محتاجة تنعيم يدوي', /شعر|هدب/.test(note) && /تنعيم|يدوي/.test(note), note.slice(0, 90));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => { await window.__pixexls.shell.ui.openSheet('review'); });
await wait(400);
await page.screenshot({ path: '/tmp/e2e271-review-empty.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
