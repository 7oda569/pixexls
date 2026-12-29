// Responsive breakpoints (req. 53): one layout per width, previewed on real pixels, audited for what
// overflows the width, saved per breakpoint, and exported at that width — without touching the original.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

await page.evaluate(async () => {
  const store = window.__pixexls.store;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const W = store.doc.width, H = store.doc.height;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#0f172a'; g.fillRect(0, 0, W, H);
  store.addImageLayer(cv.toDataURL('image/png'), W, H, 'خلفية');
  store.addLayer('shape', { name: 'بلوك', shape: 'rect', fill: '#e8b464', radius: 16, w: 300, h: 200, x: 100, y: 200 });
  store.addLayer('text', { name: 'عنوان طويل', text: 'عنوان', size: 64, x: 800, y: 400, w: 400, h: 120 });
  store.commit('rs-setup');
  await new Promise((r) => setTimeout(r, 500));
});

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('responsive');
  await new Promise((r) => setTimeout(r, 1000));
  const body = document.querySelector('.sheet-body');
  const chips = [...body.querySelectorAll('[data-rs-bp]')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
  const mobile = [...body.querySelectorAll('[data-rs-bp]')].find((b) => /390/.test(b.textContent));
  mobile?.click();
  await new Promise((r) => setTimeout(r, 900));
  const canvas = body.querySelector('#rs-preview canvas');
  const auditRows = [...body.querySelectorAll('#rs-audit li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  const state = body.querySelector('#rs-state')?.textContent?.trim() || '';
  return { chips, canvas: canvas ? { w: canvas.width, h: canvas.height } : null, auditRows, state };
});
check('فيه نقاط التوقف التلاتة', panel.chips.length === 3 && panel.chips.some((c) => /390/.test(c)) && panel.chips.some((c) => /1280/.test(c)), panel.chips.join(' | '));
check('المعاينة بترسم بعرض النقطة (٣٩٠×مقياس)', panel.canvas && panel.canvas.w > 300 && panel.canvas.w < 400, JSON.stringify(panel.canvas));
check('الفحص بيقول الطبقة اللي خارج العرض بالرقم (والخلفية مش داخلة)', panel.auditRows.some((r) => /عنوان/.test(r) && /\d+px/.test(r)) && !panel.auditRows.some((r) => /خلفية/.test(r)), panel.auditRows[0]);
check('والحالة بتعدّ الخارج والطبقات', /\d/.test(panel.state) && /طبقة/.test(panel.state), panel.state);

const refit = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  const mod = await import(new URL('js/engines/responsive.js', location.href).href);
  const store = window.__pixexls.store;
  const before = mod.auditBreakpoint(store.doc, 'mobile');
  body.querySelector('#rs-refit')?.click();
  await new Promise((r) => setTimeout(r, 900));
  const after = mod.auditBreakpoint(store.doc, 'mobile');
  const result = body.querySelector('#rs-result')?.textContent?.trim() || '';
  const baseWidth = store.doc.width;
  const baseText = store.doc.layers.find((l) => l.name === 'عنوان طويل');
  return {
    beforeOver: before.overflow.reduce((n, o) => n + o.over, 0),
    afterOver: after.overflow.reduce((n, o) => n + o.over, 0),
    result,
    baseWidth,
    baseTextX: baseText.x,
    override: baseText.responsive?.mobile || null
  };
});
check('المحاذاة التلقائية خلت مفيش حاجة خارج العرض', refit.afterOver === 0 && refit.beforeOver > 0, `${refit.beforeOver}px → ${refit.afterOver}px`);
check('وبتكتب تخطيط النقطة على الطبقة', !!refit.override && refit.override.x !== refit.baseTextX, JSON.stringify(refit.override));
check('والأصل مش اتغيّر (عرض المستند زي ما هو)', refit.baseWidth === 1080 && refit.baseTextX === 800, `${refit.baseWidth} · x ${refit.baseTextX}`);
check('وبيقول المقياس اللي استخدمه', /مقياس|scale/.test(refit.result) && /\d/.test(refit.result), refit.result);

const added = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  const input = body.querySelector('#rs-width');
  input.value = '1024';
  body.querySelector('#rs-add')?.click();
  await new Promise((r) => setTimeout(r, 700));
  const chips = [...body.querySelectorAll('[data-rs-bp]')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
  input.value = '1024';
  body.querySelector('#rs-add')?.click();
  await new Promise((r) => setTimeout(r, 500));
  const state = body.querySelector('#rs-state')?.textContent?.trim() || '';
  const store = window.__pixexls.store;
  return { chips, state, breakpoints: store.doc.breakpoints.map((b) => b.width) };
});
check('إضافة نقطة توقف بتشتغل وبتترتب بالعرض', added.breakpoints.includes(1024) && added.breakpoints.join(',') === '390,768,1024,1280', added.breakpoints.join(','));
check('والعرض المكرر بيترفض بكلام', /موجود|exists/.test(added.state), added.state);

const exported = await page.evaluate(async () => {
  const mod = await import(new URL('js/engines/responsive.js', location.href).href);
  const store = window.__pixexls.store;
  const res = mod.renderBreakpoint(store.doc, 'mobile', { scale: 1 });
  return { ok: res.ok, width: res.width, canvasW: res.canvas?.width, canvasH: res.canvas?.height };
});
check('تصدير صورة بعرض النقطة بيرجّع كانفس ٣٩٠', exported.ok && exported.canvasW === 390 && exported.canvasH > 0, JSON.stringify(exported));

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'متجاوب';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«متجاوب» في البحث بيلاقي اللوحة', search.some((l) => /متجاوب/.test(l)), search.join(' | '));

const dupes = await page.evaluate(() => {
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
});
check('مفيش معرّفات مكرّرة', dupes.length === 0, dupes.slice(0, 4).join(','));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
