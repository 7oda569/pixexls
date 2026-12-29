// Background removal with the local model (u2netp over onnxruntime-web). Everything on the device:
// no key, no server. The button says what it is doing, and the mask it produces really hides the
// background (alpha at the corners) while keeping the subject.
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
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(600);

// A test picture: a strong red disc on white. The subject is obvious, the background is flat.
const prepared = await page.evaluate(async () => {
  const cv = document.createElement('canvas');
  cv.width = 480; cv.height = 480;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 480, 480);
  g.fillStyle = '#c02020';
  g.beginPath(); g.arc(240, 240, 150, 0, Math.PI * 2); g.fill();
  const src = cv.toDataURL('image/png');
  window.__pixexls.store.addImageLayer(src, 480, 480, 'test-subject');
  await new Promise((r) => setTimeout(r, 400));
  const layer = window.__pixexls.store.active;
  await window.__pixexls.shell.ui.openSheet('mask');
  await new Promise((r) => setTimeout(r, 400));
  const body = document.querySelector('.sheet-body');
  return {
    layerName: layer?.name || '',
    hasGroup: !!body.querySelector('#bg-model-group'),
    title: body.querySelector('#bg-model-group h3')?.textContent?.trim() || '',
    note: body.querySelector('#bg-model-group .small-note')?.textContent?.trim() || '',
    button: body.querySelector('#bg-model')?.textContent?.trim() || ''
  };
});
check('الزرار موجود في لوحة الماسك', prepared.hasGroup && prepared.button.length > 0, JSON.stringify({ t: prepared.title, b: prepared.button }));
check('والملاحظة بتقول إن أول مرة بيحمّل الموديل', /٤|4/.test(prepared.note) && /مرة|once/i.test(prepared.note), prepared.note);

const started = await page.evaluate(() => {
  const b = document.querySelector('#bg-model');
  b.click();
  return document.querySelector('#bg-model-state').textContent.trim();
});
check('بيقول إنه بيجهّز الموديل بدل ما يعلّق', /موديل|model/i.test(started), started);

await page.waitForFunction(() => {
  const s = document.querySelector('#bg-model-state');
  return s && /اتشالت|removed|مشتغلش|did not run|بدل|instead/i.test(s.textContent);
}, { timeout: 150000, polling: 500 });

const out = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const state = document.querySelector('#bg-model-state').textContent.trim();
  const layer = store.doc.layers.find((l) => l.name.startsWith('test-subject')) || store.active;
  const maskOps = (layer.mask?.ops || []).filter((o) => o.type === 'image' && o.mode === 'hide');
  let corner = null; let centre = null;
  if (maskOps.length) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = maskOps[maskOps.length - 1].src; });
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
    const px = (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return d[3]; };
    corner = px(6, 6);
    centre = px(Math.round(img.width / 2), Math.round(img.height / 2));
  }
  return { state, maskOps: maskOps.length, corner, centre, w: layer?.mask ? 1 : 0 };
});
check('الموديل خلّص وقال إن الخلفية اتشالت', /اتشالت|removed/.test(out.state), out.state);
check('اتعمل ماسك حقيقي على الطبقة', out.maskOps >= 1, String(out.maskOps));
check('الركن اتشال (الخلفية شفافة في الماسك)', out.corner !== null && out.corner >= 200, String(out.corner));
check('والموضوع فضل (المركز مش متشال)', out.centre !== null && out.centre <= 60, String(out.centre));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.screenshot({ path: '/tmp/e2e268-bg-model.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
