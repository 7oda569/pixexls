import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8d E2E: frame names (desktop) and duplicate/delete on the phone.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// --- desktop: rename a frame
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile77-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

await page.evaluate(() => {
  const { store } = window.__pixexls;
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { x: 100, y: 100, w: 200, h: 200, fill: '#8b5cf6' }, { coalesce: false });
  store.addFrame();
  store.addFrame();
  document.querySelector('[data-btab="timeline"]').click();
});
await wait(700);

const renamed = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.activeFrame = 1;
  const input = document.querySelector('#tl-name');
  input.value = 'مشهد الافتتاح';
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 500));
  return { name: store.frames()[1].name, chip: document.querySelectorAll('.tl-frame-name')[1]?.textContent?.trim(), inputValue: document.querySelector('#tl-name')?.value };
});
check('اسم الإطار بيتغيّر', renamed.name === 'مشهد الافتتاح', renamed.name);
check('الشريط بيعرض الاسم الجديد', renamed.chip === 'مشهد الافتتاح', renamed.chip || 'none');

const empty = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.frames()[1].name;
  const r = store.renameFrame(1, '   ');
  await new Promise((res) => setTimeout(res, 200));
  return { ok: r.ok, name: store.frames()[1].name, before };
});
check('اسم فاضي بيترفض', empty.ok === false && empty.name === empty.before, empty.name);

// the name survives a project round trip
const round = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const engine = await import(`${location.pathname.replace(/[^/]*$/, '')}js/engines/export-engine.js`);
  const text = await engine.projectFileBlob(store.doc).text();
  await store.importProjectFile(text);
  await new Promise((r) => setTimeout(r, 500));
  return store.frames().map((f) => f.name);
});
check('اسم الإطار بيتحفظ مع المشروع', round.includes('مشهد الافتتاح'), round.join(' | '));
await browser.close();

// --- phone: duplicate and delete frames
const phone = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile77m-')) });
const mp = await phone.newPage();
mp.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await mp.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await mp.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1800);
await mp.evaluate(() => {
  const { store } = window.__pixexls;
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { x: 60, y: 60, w: 220, h: 220, fill: '#22d3ee' }, { coalesce: false });
  store.addFrame();
  document.querySelector('[data-mtab="timeline"]').click();
});
await wait(700);

const mob = await mp.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.frames().length;
  document.querySelector('#mtl-dup').click();
  await new Promise((r) => setTimeout(r, 400));
  const afterDup = store.frames().length;
  document.querySelector('#mtl-del').click();
  await new Promise((r) => setTimeout(r, 400));
  const afterDel = store.frames().length;
  return { before, afterDup, afterDel };
});
check('تكرار الإطار من الموبايل بيشتغل', mob.afterDup === mob.before + 1, `${mob.before} → ${mob.afterDup}`);
check('حذف الإطار من الموبايل بيشتغل', mob.afterDel === mob.before, `${mob.afterDup} → ${mob.afterDel}`);

const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check('مفيش سحب أفقي على الموبايل', overflow <= 1, `${overflow}px`);
await mp.screenshot({ path: '/workspace/pixexls/tests/shots/820-frame-names.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await phone.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
