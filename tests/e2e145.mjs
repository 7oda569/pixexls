// Bleed E2E: print margins around the artwork — the document keeps the size, the export grows by
// the bleed and fills it with the document background, and the option only works when a bleed is set.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile145-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const setup = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  s.doc.background = 'color';
  s.doc.backgroundColor = '#ffffff';
  s.addLayer('shape', { shape: 'rect', x: 0, y: 0, w: 400, h: 400, fill: '#d92b2b' });
  s.commit('setup');
  const out = s.setBleed({ top: 30, right: 30, bottom: 30, left: 30 });
  return { out, bleed: s.doc.bleed, w: s.doc.width, h: s.doc.height };
});
check('الـbleed بيتظبط ويتحفظ على المستند', setup.out === true && setup.bleed.top === 30, JSON.stringify(setup.bleed));
check('ومقاس المستند نفسه مابيتغيّرش', setup.w === 1080 && setup.h === 1080, `${setup.w}×${setup.h}`);

const exports = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const ee = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const plain = ee.flatten(s.doc, { scale: 1 });
  const withBleed = ee.flattenWithBleed(s.doc, { scale: 1 });
  const px = (cv, x, y) => { const d = cv.getContext('2d').getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
  const img = await ee.exportImage(s.doc, 'png', 0.92, { scale: 1, bleed: true });
  const layer = s.doc.layers[0];
  // Sample the middle of the artwork: the new-shape preset is a pill, so its corners are empty.
  const cx = Math.round(layer.x + layer.w / 2);
  const cy = Math.round(layer.y + layer.h / 2);
  return {
    plain: [plain.width, plain.height],
    bleed: [withBleed.width, withBleed.height],
    corner: px(withBleed, 5, 5),
    artAtBleed: px(withBleed, cx + 30, cy + 30),
    artPlain: px(plain, cx, cy),
    bandLeft: px(withBleed, 3, cy + 30),
    bandTop: px(withBleed, cx + 30, 3),
    centre: [cx, cy],
    inside: px(withBleed, 200, 200),
    blobSize: img.blob.size,
    imgCanvas: [img.canvas.width, img.canvas.height]
  };
});
check('التسطيح العادي بمقاس المستند', exports.plain[0] === 1080 && exports.plain[1] === 1080, exports.plain.join('×'));
check('ومع الـbleed بيكبر ٣٠ من كل ناحية', exports.bleed[0] === 1140 && exports.bleed[1] === 1140, exports.bleed.join('×'));
check('والمنطقة الزيادة بلون الخلفية', exports.corner.join(',') === '255,255,255,255', exports.corner.join(','));
check('والرسم بدأ بعد الـbleed بالظبط', exports.artAtBleed.join(',') === exports.artPlain.join(',') && exports.artAtBleed[0] === 217, `bleed ${exports.artAtBleed.join(',')} = plain ${exports.artPlain.join(',')} @${exports.centre.join(',')}`);
check('وشريط الـbleed فاضي من الرسم', exports.bandLeft.join(',') === '255,255,255,255' && exports.bandTop.join(',') === '255,255,255,255', `${exports.bandLeft.join(',')} / ${exports.bandTop.join(',')}`);
check('وجوه التصميم زي ما هو', exports.inside[0] === 217, exports.inside.join(','));
check('والتصدير الفعلي بيرجّع الصورة بالـbleed', exports.imgCanvas[0] === 1140 && exports.blobSize > 1000, `${exports.imgCanvas.join('×')} · ${exports.blobSize}b`);

const noBleed = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.setBleed({ top: 0, right: 0, bottom: 0, left: 0 });
  const ee = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const cv = ee.flattenWithBleed(s.doc, { scale: 1 });
  const back = s.setBleed({ top: 30, right: 30, bottom: 30, left: 30 });
  return { size: [cv.width, cv.height], back };
});
check('من غير bleed التصدير بمقاس المستند', noBleed.size[0] === 1080, noBleed.size.join('×'));

// The export panel offers the option and remembers it.
const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  const s = window.__pixexls.store;
  const box = document.querySelector('#ex-bleed');
  const val = document.querySelector('#ex-bleed-val');
  const before = { disabled: box ? box.disabled : null, val: val ? val.value : null };
  // Zero it out first, so the panel has to switch the option on itself.
  if (val) { val.value = '0'; val.dispatchEvent(new Event('change')); }
  await new Promise((r) => setTimeout(r, 150));
  const atZero = { disabled: box.disabled, checked: box.checked, doc: s.doc.bleed.top };
  if (val) { val.value = '24'; val.dispatchEvent(new Event('change')); }
  await new Promise((r) => setTimeout(r, 200));
  const at24 = { disabled: box.disabled, checked: box.checked, doc: s.doc.bleed.left, label: document.querySelector('#ex-bleed-lbl').textContent.trim(), opts: window.__pixexls.ui.exportOpts };
  const sizeText = document.querySelector('#ex-size')?.textContent || '';
  return { has: !!box, hasVal: !!val, before, atZero, at24, sizeText };
});
check('لوحة التصدير فيها خيار الـbleed ورقمه', panel.has === true && panel.hasVal === true, JSON.stringify(panel.before));
check('رقم صفر بيقفل الخيار', panel.atZero.disabled === true && panel.atZero.doc === 0, JSON.stringify(panel.atZero));
check('ورقم ٢٤ بيحفظه على المستند ويفتح الخيار', panel.at24.doc === 24 && panel.at24.checked === true && panel.at24.opts?.bleed === true, `${JSON.stringify(panel.at24.doc)} · ${panel.at24.label} · opts.bleed=${panel.at24.opts?.bleed}`);

// Bleed survives the project round trip.
const rt = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.setBleed({ top: 30, right: 30, bottom: 30, left: 30 });
  const de = await import(new URL('js/engines/document-engine.js', document.baseURI).href);
  const snap = de.modelDoc(s.doc);
  const back = de.validateDocument(JSON.parse(JSON.stringify(snap)));
  return { saved: snap.bleed, loaded: back.bleed };
});
check('والمقاس الناتج في اللوحة بيحسب الـbleed', /\+bleed 24/.test(panel.sizeText) && /1128/.test(panel.sizeText), panel.sizeText);
check('والـbleed بيتحفظ في المشروع', rt.loaded.top === 30 && rt.loaded.left === 30, JSON.stringify(rt.loaded));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e145.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
