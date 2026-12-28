// Mobile layout gate E2E: on a 390px phone no panel scrolls sideways, and the small icon buttons
// in a layer row are big enough for a thumb. The desktop sizes must not change.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile177-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(800);

const mobile = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.addLayer('text'); s.addLayer('shape');
  const kinds = ['layers', 'export', 'text', 'adjust', 'filters', 'pages', 'projects', 'settings', 'about', 'shortcuts'];
  const overflow = [];
  let minBtn = 999;
  let minCheck = 999;
  for (const kind of kinds) {
    window.__pixexls.ui.openSheet(kind);
    await new Promise((r) => setTimeout(r, 450));
    const body = document.querySelector('#sheet-body');
    if (!body) { overflow.push({ kind, missing: true }); continue; }
    const over = body.scrollWidth - body.clientWidth;
    if (over > 1) overflow.push({ kind, over });
    for (const b of body.querySelectorAll('.mini-btn')) minBtn = Math.min(minBtn, Math.round(b.getBoundingClientRect().height));
    for (const c of body.querySelectorAll('input[type=checkbox]')) minCheck = Math.min(minCheck, Math.round(c.getBoundingClientRect().height));
    window.__pixexls.ui.closeSheet();
    await new Promise((r) => setTimeout(r, 120));
  }
  return { overflow, minBtn, minCheck, sheets: kinds.length };
});
check('عشر شيتات بتفتح على موبايل ٣٩٠', mobile.sheets === 10 && mobile.overflow.every((o) => !o.missing), '');
check('مفيش شيت بيتزحلق أفقي', mobile.overflow.filter((o) => o.over > 1).length === 0, JSON.stringify(mobile.overflow));
check('أزرار الأيقونات في صف الطبقة ≥ ٣٤ بكسل', mobile.minBtn >= 34, `${mobile.minBtn}px`);
check('التشيك بوكس ≥ ١٨ بكسل', mobile.minCheck >= 18, `${mobile.minCheck}px`);

// a second page for the desktop sizes: changing isMobile reloads the first one
const desktopPage = await browser.newPage();
await desktopPage.setCacheEnabled(false);
desktopPage.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await desktopPage.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await desktopPage.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await desktopPage.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);
const desktop = await desktopPage.evaluate(async () => {
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 500));
  const body = document.querySelector('#sheet-body');
  const btn = body.querySelector('.mini-btn');
  const box = body.querySelector('input[type=checkbox]');
  return { size: btn ? Math.round(btn.getBoundingClientRect().height) : -1, check: box ? Math.round(box.getBoundingClientRect().height) : -1 };
});
check('وعلى الديسكتوب الأزرار زي ما هي (٢٨)', desktop.size === 28, `${desktop.size}px`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
