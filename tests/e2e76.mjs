import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8c E2E: mobile parity finished — video resolution and loop playback on the phone.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile76-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1800);

await page.evaluate(() => {
  const { store } = window.__pixexls;
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { x: 40, y: 40, w: 300, h: 300, fill: '#8b5cf6' }, { coalesce: false });
  store.addFrame();
  store.addFrame();
  store.updateLayer(s.id, { x: 500 }, { coalesce: false });
  store.saveCurrentFrame();
  document.querySelector('[data-mtab="timeline"]').click();
});
await wait(800);

const ui = await page.evaluate(() => {
  const bar = document.getElementById('mep-body');
  const sel = bar.querySelector('#mtl-vres');
  const loop = bar.querySelector('#mtl-loop');
  return {
    resolutions: sel ? [...sel.options].map((o) => o.value) : [],
    selected: sel?.value,
    loop: !!loop,
    loopChecked: loop?.checked,
    overflow: document.documentElement.scrollWidth - window.innerWidth
  };
});
check('اختيار دقة الفيديو موجود على الموبايل', ui.resolutions.join(',') === '0.5,0.75,1', ui.resolutions.join(','));
check('خيار التكرار موجود ومطفي افتراضيًا', ui.loop && ui.loopChecked === false, String(ui.loopChecked));
check('مفيش سحب أفقي بعد الإضافات', ui.overflow <= 1, `${ui.overflow}px`);

// the resolution drives the export from the phone
const sizes = await page.evaluate(async () => {
  const { store, videoEngine } = window.__pixexls;
  const half = await videoEngine.exportFramesVideo(store, { scale: 0.5, perFrame: true });
  const full = await videoEngine.exportFramesVideo(store, { scale: 1, perFrame: true });
  return { half: half.width, full: full.width, doc: store.doc.width };
});
check('الدقة النصية بتطلّع نص المقاس', sizes.half === sizes.doc / 2, `${sizes.half} / ${sizes.doc}`);
check('الدقة الكاملة بتطلّع المقاس الكامل', sizes.full === sizes.doc, String(sizes.full));

// loop playback on the phone keeps going until stopped
const loopRun = await page.evaluate(async () => {
  const box = document.querySelector('#mtl-loop');
  box.checked = true;
  box.dispatchEvent(new Event('change', { bubbles: true }));
  const btn = document.querySelector('#mtl-play');
  btn.click();
  await new Promise((r) => setTimeout(r, 3000));
  const label = btn.textContent.trim();
  const running = /إيقاف|Stop/.test(label);
  btn.click();
  await new Promise((r) => setTimeout(r, 300));
  return { running, afterStop: btn.textContent.trim(), loopFlag: window.__pixexls.mobile.loopPlayback };
});
check('التكرار على الموبايل بيفضل شغال', loopRun.running === true, String(loopRun.running));
check('الإيقاف بيرجّع الزرار', /تشغيل|Play/.test(loopRun.afterStop), loopRun.afterStop);
check('العلم محفوظ على كائن الموبايل', loopRun.loopFlag === true, String(loopRun.loopFlag));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/810-m-parity.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
