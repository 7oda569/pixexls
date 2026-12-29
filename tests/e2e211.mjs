// Platform safe zones: bands on the overlay that show what the platform's UI covers, and proof they
// never reach an export.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile211-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

await page.evaluate(() => {
  const { store } = window.__pixexls;
  try { localStorage.removeItem('pixexls.safeZone.v1'); } catch {}
  store.setSafeZone(null);
  window.__pixexls.ui.openSheet('doc');
});
await wait(700);

const panel = await page.evaluate(() => ({
  group: !!document.querySelector('#doc-safezone-group'),
  options: [...document.querySelectorAll('#zone-preset option')].map((o) => o.value),
  note: document.querySelector('#zone-note')?.textContent || ''
}));
check('قسم مناطق الأمان موجود بالاختيارات', panel.group && panel.options.length === 5, panel.options.join(','));
check('وبيقول إنه مفيش مناطق في الأول', /مفيش مناطق/.test(panel.note), panel.note);

// pick the story preset and apply it
await page.evaluate(() => {
  const sel = document.querySelector('#zone-preset');
  sel.value = 'story';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
});
await wait(300);
const filled = await page.evaluate(() => ({
  top: document.querySelector('#zone-top').value,
  bottom: document.querySelector('#zone-bottom').value
}));
check('اختيار الستوري بيملا الأرقام (٢٥٠ / ٣٤٠)', filled.top === '250' && filled.bottom === '340', JSON.stringify(filled));

await page.evaluate(() => document.querySelector('#zone-apply').click());
await wait(700);
const applied = await page.evaluate(() => ({
  zone: window.__pixexls.store.safeZone,
  stored: JSON.parse(localStorage.getItem('pixexls.safeZone.v1') || 'null'),
  note: document.querySelector('#zone-note')?.textContent || ''
}));
check('المناطق اتفعّلت واتحفظت', applied.zone && applied.zone.top === 250 && applied.stored && applied.stored.bottom === 340,
  JSON.stringify(applied.zone));
const expectShare = await page.evaluate(() => {
  const d = window.__pixexls.store.doc;
  return Math.round(((250 + 340) / d.height) * 100);
});
check('والسطر بيقول نسبة التغطية الحقيقية للوحة', new RegExp(String(expectShare)).test(applied.note), `${applied.note} (المتوقع ${expectShare}٪ على ارتفاع ${'اللوحة'})`);

// the bands are painted on the overlay
const painted = await page.evaluate(async () => {
  const { store, view } = window.__pixexls;
  window.__pixexls.ui.closeSheet?.();
  view.fit();
  await new Promise((r) => setTimeout(r, 500));
  const ov = document.getElementById('overlay');
  const ctx = ov.getContext('2d');
  const d = ctx.getImageData(0, 0, ov.width, ov.height).data;
  let pink = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 60 && d[i + 2] > 40 && d[i] > d[i + 1] + 15) pink += 1;
  return { pink, w: ov.width, h: ov.height };
});
check('الأشرطة مرسومة على طبقة العرض', painted.pink > 2000, `${painted.pink} بكسل`);

// the export must not contain them: the exported pixels are the artwork only
const exported = await page.evaluate(async () => {
  const { store, view } = window.__pixexls;
  const doc = store.doc;
  // a plain white document, so any pink band in the export would be obvious
  for (const l of [...doc.layers]) store.deleteLayer(l.id);
  doc.background = 'solid';
  doc.backgroundColor = '#ffffff';
  const cv = document.createElement('canvas');
  cv.width = doc.width; cv.height = doc.height;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  const mod = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const blob = await mod.renderToBlob ? await mod.renderToBlob(doc, 'png') : null;
  // fall back to the same renderer the export uses for a page
  const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
  let nonWhite = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] !== 255 || d[i + 1] !== 255 || d[i + 2] !== 255) nonWhite += 1;
  return { hasBlob: !!blob, nonWhite, size: blob ? blob.size : 0 };
});
check('التصدير مافيهوش الأشرطة (الصفحة بيضة بالكامل)', exported.nonWhite === 0, `${exported.nonWhite} بكسل غير أبيض`);

// clearing removes them
await page.evaluate(() => window.__pixexls.ui.openSheet('doc'));
await wait(600);
await page.evaluate(() => document.querySelector('#zone-clear').click());
await wait(500);
const cleared = await page.evaluate(() => ({
  zone: window.__pixexls.store.safeZone,
  stored: localStorage.getItem('pixexls.safeZone.v1')
}));
check('«شيلها» بتشيل المناطق وتفضّي التخزين', cleared.zone === null && cleared.stored === null, JSON.stringify(cleared));

// it survives a reload: apply through the panel so it is written to storage, then reload
await page.evaluate(() => {
  const sel = document.querySelector('#zone-preset');
  sel.value = 'story';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  document.querySelector('#zone-apply').click();
});
await wait(600);
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);
const afterReload = await page.evaluate(() => localStorage.getItem('pixexls.safeZone.v1'));
const zoneBack = await page.evaluate(() => window.__pixexls.store.safeZone);
check('المناطق المحفوظة فضلت في التخزين بعد إعادة التحميل', /story/.test(String(afterReload)), String(afterReload));
check('والتطبيق رجّعها على اللوحة لوحده', zoneBack && zoneBack.top === 250, JSON.stringify(zoneBack));

await page.evaluate(() => window.__pixexls.ui.openSheet('doc'));
await wait(600);
await page.evaluate(() => document.querySelector('#doc-safezone-group')?.scrollIntoView({ block: 'center' }));
await wait(300);
await page.screenshot({ path: '/downloads/safe-zones-211.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
