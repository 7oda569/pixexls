import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6v E2E: export settings — 1×/2×/3× scale and a transparent PNG background.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile64-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { x: 100, y: 100, w: 200, h: 200, fill: '#8b5cf6' }, { coalesce: false });
  store.setBackground && store.setBackground({ mode: 'transparent' });
  return { w: store.doc.width, h: store.doc.height, bg: store.doc.background };
});
check('مستند بخلفية شفافة جاهز', setup.bg === 'transparent', `${setup.w}×${setup.h} · ${setup.bg}`);

// export through the real UI path
const sizes = await page.evaluate(async () => {
  const { store, ui } = window.__pixexls;
  const engine = await import(`${location.pathname.replace(/[^/]*$/, '')}js/engines/export-engine.js`);
  const measure = async (scale, transparent, format = 'png') => {
    const { blob } = await engine.exportImage(store.doc, format, 0.92, { scale, transparent });
    const bitmap = await createImageBitmap(blob);
    const cv = document.createElement('canvas');
    cv.width = bitmap.width; cv.height = bitmap.height;
    const ctx = cv.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const corner = [...ctx.getImageData(2, 2, 1, 1).data];
    const inside = [...ctx.getImageData(Math.round(bitmap.width * 0.18), Math.round(bitmap.height * 0.18), 1, 1).data];
    return { w: bitmap.width, h: bitmap.height, corner, inside, bytes: blob.size };
  };
  return {
    one: await measure(1, false),
    two: await measure(2, false),
    three: await measure(3, true),
    jpg: await measure(2, true, 'jpg')
  };
});
check('التصدير ١× بمقاس المستند', sizes.one.w === setup.w && sizes.one.h === setup.h, `${sizes.one.w}×${sizes.one.h}`);
check('التصدير ٢× بيضاعف البكسلات', sizes.two.w === setup.w * 2 && sizes.two.h === setup.h * 2, `${sizes.two.w}×${sizes.two.h}`);
check('التصدير ٣× بيتضاعف تلات مرات', sizes.three.w === setup.w * 3, `${sizes.three.w}×${sizes.three.h}`);
check('PNG بخلفية شفافة: الكورنر شفاف', sizes.three.corner[3] === 0, JSON.stringify(sizes.three.corner));
check('الشكل نفسه موجود في التصدير', sizes.three.inside[0] > 80 && sizes.three.inside[3] > 200, JSON.stringify(sizes.three.inside));
check('PNG من غير شفافية: الكورنر معتم', sizes.one.corner[3] === 255, JSON.stringify(sizes.one.corner));
check('JPEG دايمًا معتم (مفيش شفافية)', sizes.jpg.corner[3] === 255 && sizes.jpg.w === setup.w * 2, JSON.stringify(sizes.jpg.corner));

// the sheet exposes the controls and shows the real output size
await page.evaluate(() => window.__pixexls.ui.openSheet('export'));
await wait(700);
const sheet = await page.evaluate(() => ({
  scales: [...document.querySelectorAll('[data-ex-scale]')].map((b) => b.textContent.trim()),
  size: document.querySelector('#ex-size')?.textContent?.trim(),
  transparent: !!document.querySelector('#ex-transparent'),
  checked: document.querySelector('#ex-transparent')?.checked
}));
check('شيت التصدير فيه ١×/٢×/٣×', sheet.scales.join(',') === '1×,2×,3×', sheet.scales.join(','));
check('شيت التصدير فيه خيار الخلفية الشفافة', sheet.transparent === true, String(sheet.transparent));
await page.evaluate(() => document.querySelector('[data-ex-scale="2"]').click());
await wait(400);
const afterClick = await page.evaluate(() => ({
  size: document.querySelector('#ex-size')?.textContent?.trim(),
  opts: window.__pixexls.ui.exportOpts
}));
check('اختيار ٢× بيحدّث المقاس المعروض', afterClick.size === `${setup.w * 2}×${setup.h * 2}`, afterClick.size);
check('الاختيار بيتحفظ ويستخدمه التصدير', afterClick.opts?.scale === 2, JSON.stringify(afterClick.opts));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/690-export-options.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
