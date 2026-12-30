// A timeline frame carries the snapshot taken when it was created. If the design was empty at that
// moment, that snapshot stays empty for ever — which is why every MP4/GIF export came out black and
// byte-identical no matter what the user drew afterwards. The exporter must render the live document
// when it holds content the snapshot does not, and the rendered frame must contain the design's pixels.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch {}
});
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await page.evaluate(() => document.getElementById('first-run')?.remove());

const out = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const m = await import(new URL('js/engines/mp4-engine.js', location.href).href);
  const { validateDocument } = await import(new URL('js/engines/document-engine.js', location.href).href);
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', location.href).href);

  // A frame created while the canvas was empty: this is the snapshot the auditor's export used.
  const emptySnap = { width: s.doc.width, height: s.doc.height, layers: [] };
  const beforeDraw = m.frameDocument(s, emptySnap);

  const c = document.createElement('canvas'); c.width = 600; c.height = 600;
  const x = c.getContext('2d'); x.fillStyle = '#d4a017'; x.fillRect(0, 0, 600, 600);
  s.addImageLayer(c.toDataURL(), 600, 600, 'ذهبي');
  await new Promise((r) => setTimeout(r, 500));
  const afterDraw = m.frameDocument(s, emptySnap);

  // Render the chosen document at the export's own scale and count the design's pixels.
  const doc = validateDocument(JSON.parse(JSON.stringify(afterDraw.doc)));
  const W = doc.width, H = doc.height;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  renderDocument(doc, ctx, { scale: 1, timeMs: 0 });
  const d = ctx.getImageData(0, 0, W, H).data;
  let painted = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 8 || d[i + 1] > 8 || d[i + 2] > 8) painted++;

  // And a snapshot that does have the design must still win (no behaviour change for real frames).
  const fullSnap = JSON.parse(JSON.stringify(afterDraw.doc));
  const keepsSnap = m.frameDocument(s, fullSnap);
  return {
    beforeSrc: beforeDraw.source,
    afterSrc: afterDraw.source,
    keepsSnap: keepsSnap.source,
    painted, total: W * H,
    ratio: Math.round((painted / (W * H)) * 1000) / 10
  };
});
check('لقطة فاضية + تصميم فيه شغل → بيرسم من التصميم الحالي', out.afterSrc === 'live', out.afterSrc);
check('ولقطة فيها التصميم بتفضل هي المستخدمة', out.keepsSnap === 'snapshot', out.keepsSnap);
check('والفريم الناتج فيه بكسلات التصميم (مش أسود)', out.ratio > 20, `${out.ratio}% (${out.painted}/${out.total})`);
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));

await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
