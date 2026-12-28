import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8b E2E: the mobile timeline gets the same powers — duration, transition,
// video export — without breaking the phone layout.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile75-')) });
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
  return {
    chips: [...bar.querySelectorAll('.chip')].map((b) => b.textContent.trim()),
    hasDur: !!bar.querySelector('#mtl-dur'),
    hasTrans: !!bar.querySelector('#mtl-trans'),
    videoDisabled: bar.querySelector('#mtl-video')?.disabled,
    transOptions: [...(bar.querySelectorAll('#mtl-trans option'))].map((o) => o.value),
    pageOverflow: document.documentElement.scrollWidth - window.innerWidth
  };
});
check('شريط الموبايل فيه إطارات وتشغيل', ui.chips.length >= 4, ui.chips.join(' | '));
check('خانة المدة موجودة على الموبايل', ui.hasDur, String(ui.hasDur));
check('اختيار الانتقال موجود', ui.hasTrans && ui.transOptions.join(',') === 'none,fade,slide,wipe', ui.transOptions.join(','));
check('زر تصدير الفيديو شغال (إطارين موجودين)', ui.videoDisabled === false, String(ui.videoDisabled));
check('مفيش سحب أفقي على الموبايل', ui.pageOverflow <= 1, `${ui.pageOverflow}px`);

const dur = await page.evaluate(async () => {
  const input = document.querySelector('#mtl-dur');
  input.value = '650';
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  return { durations: window.__pixexls.store.frames().map((f) => f.duration), inputValue: input.value };
});
check('المدة بتتحفظ من الموبايل', dur.durations.includes(650), dur.durations.join(','));

// export from the phone UI
const exported = await page.evaluate(async () => {
  let download = null;
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { download = this.download || ''; };
  const btn = document.querySelector('#mtl-video');
  btn.click();
  await new Promise((r) => setTimeout(r, 7000));
  HTMLAnchorElement.prototype.click = orig;
  return { download, label: btn.textContent.trim(), disabled: btn.disabled };
});
check('التصدير من الموبايل بينزّل .webm', /\.webm$/.test(exported.download || ''), exported.download || 'none');
check('الزرار بيرجع لحالته بعد التصدير', exported.disabled === false && /تصدير فيديو|Export/.test(exported.label), exported.label);

await page.screenshot({ path: '/workspace/pixexls/tests/shots/800-m-timeline-full.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
