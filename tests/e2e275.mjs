// Before/after comparison (req. 158): save a version, change the design, and the panel shows both
// renders at the same scale plus an honest count of what moved.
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
await wait(700);

const setup = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const mk = (name, x, y, colour) => {
    const cv = document.createElement('canvas'); cv.width = 200; cv.height = 200;
    const g = cv.getContext('2d'); g.fillStyle = colour; g.fillRect(0, 0, 200, 200);
    store.addImageLayer(cv.toDataURL('image/png'), 200, 200, name);
    const l = store.doc.layers[store.doc.layers.length - 1];
    store.updateLayer(l.id, { x, y }, { commit: false });
    return l.id;
  };
  const boxId = mk('box', 100, 100, '#7c3aed');
  store.commit('setup');
  await new Promise((r) => setTimeout(r, 300));
  const saved = await store.createVersion('قبل التعديل');
  // Now move it and add another layer: exactly what a comparison should catch.
  store.updateLayer(boxId, { x: 300, y: 240 }, { commit: false });
  mk('second', 500, 500, '#e0b050');
  store.commit('change');
  await new Promise((r) => setTimeout(r, 400));
  return { saved: !!saved, versions: (await store.listVersions()).length };
});
check('اتحفظ إصدار قبل التعديل', setup.saved && setup.versions >= 1, JSON.stringify(setup));

const panel = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('compare');
  await new Promise((r) => setTimeout(r, 1500));
  const body = document.querySelector('.sheet-body');
  return {
    title: document.querySelector('#sheet-title')?.textContent?.trim() || '',
    options: body.querySelectorAll('#cmp-version option').length,
    viewShown: !body.querySelector('#cmp-view')?.hidden,
    beforeSrc: (body.querySelector('#cmp-before')?.src || '').slice(0, 22),
    afterSrc: (body.querySelector('#cmp-after')?.src || '').slice(0, 22),
    summary: body.querySelector('#cmp-summary')?.textContent?.trim() || '',
    detail: body.querySelector('#cmp-detail')?.textContent?.trim() || '',
    state: body.querySelector('#cmp-state')?.textContent?.trim() || ''
  };
});
check('لوحة المقارنة بتفتح وبتعرض الإصدارات', panel.options >= 1 && panel.viewShown, JSON.stringify({ o: panel.options, v: panel.viewShown }));
check('الصورتين مرسومتين فعلًا', panel.beforeSrc.startsWith('data:image/') && panel.afterSrc.startsWith('data:image/'), JSON.stringify({ b: panel.beforeSrc, a: panel.afterSrc }));
check('الملخّص بيقول اللي اتغيّر بالأرقام', /اتضافت|moved|اتحركت/.test(panel.summary) && /\d/.test(panel.summary), panel.summary);
check('والتفصيل بيسمّي الطبقات', /box|second/.test(panel.detail), panel.detail.replace(/\s+/g, ' ').slice(0, 90));

const wipe = await page.evaluate(async () => {
  const range = document.querySelector('#cmp-range');
  range.value = '80';
  range.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 200));
  return { clip: document.querySelector('#cmp-clip').style.width, handle: document.querySelector('#cmp-handle').style.left };
});
check('السحب بيحرّك الحد بين الصورتين', wipe.clip === '80%' && wipe.handle === '80%', JSON.stringify(wipe));

const identical = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { compareDocs, describeDiff } = await import(new URL('js/engines/compare.js', location.href).href);
  const diff = compareDocs(store.doc, store.doc);
  return { total: diff.total, text: describeDiff(diff, 'ar') };
});
check('نفس المستند = صفر فرق', identical.total === 0 && /مفيش فرق/.test(identical.text), identical.text);

const noRef = await page.evaluate(async () => {
  document.querySelector('[data-src="reference"]').click();
  await new Promise((r) => setTimeout(r, 900));
  return document.querySelector('#cmp-state')?.textContent?.trim() || '';
});
check('مفيش مرجع = رسالة بتقول إزاي تضيفه', /مرجع|reference/.test(noRef), noRef.slice(0, 90));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => {
  document.querySelector('[data-src="version"]').click();
  await new Promise((r) => setTimeout(r, 1200));
});
await wait(400);
await page.screenshot({ path: '/tmp/e2e275-compare.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
