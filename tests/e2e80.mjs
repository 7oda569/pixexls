import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8h E2E: the «Edit Video» quick tool opens the real timeline (no dead button).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile80-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const tools = await page.evaluate(() => {
  const btns = [...document.querySelectorAll('#quick-tools .qt')].map((b) => ({
    label: b.textContent.replace('قريبًا', '').trim(),
    disabled: b.disabled,
    soon: /قريبًا/.test(b.textContent)
  }));
  return btns;
});
const video = tools.find((b) => /Edit Video/i.test(b.label));
const cube = tools.find((b) => /3D Model/i.test(b.label));
check('«Edit Video» بقى زرار شغال', !!video && !video.disabled && !video.soon, JSON.stringify(video));
check('«3D Model» كمان بقى شغال (بقى بيفتح لوحة 3D)', !!cube && !cube.disabled && !cube.soon, JSON.stringify(cube));

await page.evaluate(() => {
  const btns = [...document.querySelectorAll('#quick-tools .qt')];
  btns.find((b) => /Edit Video/i.test(b.textContent))?.click();
});
await wait(700);
const opened = await page.evaluate(() => {
  const active = document.querySelector('#bottom-tabs .ptab.active');
  const body = document.getElementById('bottom-body');
  return {
    tab: active?.dataset.btab || '',
    docked: window.__pixexls.shell.docked.bottom,
    frames: window.__pixexls.store.frames().length,
    hasAdd: !!body.querySelector('[data-fr-add], #fr-add, #tl-add'),
    text: body.textContent.slice(0, 60)
  };
});
check('الضغط عليه بيفتح تاب الخط الزمني', opened.tab === 'timeline' && opened.docked === 'timeline', opened.tab);
check('لوحة الخط الزمني فيها أدوات إطارات حقيقية', opened.hasAdd || opened.frames >= 1, `${opened.frames} إطار · ${opened.text.slice(0, 30)}`);

const added = await page.evaluate(() => {
  const before = window.__pixexls.store.frames().length;
  const btn = document.querySelector('[data-fr-add], #fr-add, #tl-add');
  btn?.click();
  return { before, after: window.__pixexls.store.frames().length };
});
check('إضافة إطار من اللوحة شغالة', added.after === added.before + 1, `${added.before} → ${added.after}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/860-quick-video.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
