import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5m E2E: the gradients tab inside the phone editor panel (390x844).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile36-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1800);

const tabs = await page.evaluate(() => [...document.querySelectorAll('.mep-tab')].map((b) => b.textContent.trim()));
check('تاب التدرجات موجود في محرر الموبايل', tabs.includes('تدرجات'), tabs.join('|'));

await page.evaluate(() => [...document.querySelectorAll('.mep-tab')].find((b) => b.textContent.trim() === 'تدرجات')?.click());
await wait(500);
const state = await page.evaluate(() => ({
  presets: document.querySelectorAll('[data-mgrad]').length,
  note: document.querySelector('.mgrad-target')?.textContent || '',
  clearDisabled: document.querySelector('#mgrad-clear')?.disabled ?? null,
  bodySW: document.getElementById('mep-body')?.scrollWidth,
  bodyCW: document.getElementById('mep-body')?.clientWidth,
  docSW: document.documentElement.scrollWidth,
  docCW: document.documentElement.clientWidth
}));
check('٨ تدرجات على الموبايل', state.presets === 8, String(state.presets));
check('الهدف مكتوب (خلفية المستند في مستند فاضي)', /خلفية المستند/.test(state.note), state.note.slice(0, 40));
check('«بدون تدرج» معطّل قبل التطبيق', state.clearDisabled === true);
check('مفيش سحب أفقي في اللوحة ولا في الصفحة', state.bodySW === state.bodyCW && state.docSW === state.docCW,
  `${state.bodySW}/${state.bodyCW} · ${state.docSW}/${state.docCW}`);

const sample = async () => page.evaluate(() => {
  const cv = document.getElementById('view');
  const ctx = cv.getContext('2d');
  const at = (px, py) => { const d = ctx.getImageData(Math.round(cv.width * px), Math.round(cv.height * py), 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
  return { top: at(0.5, 0.08), bottom: at(0.5, 0.92) };
});
const before = await sample();
check('قبل التطبيق الخلفية شفافة', before.top[3] === 0);

await page.evaluate(() => document.querySelector('[data-mgrad="sunset"]').click());
await wait(800);
const after = await sample();
const d = Math.abs(after.top[0] - after.bottom[0]) + Math.abs(after.top[1] - after.bottom[1]) + Math.abs(after.top[2] - after.bottom[2]);
check('التدرج اتطبّق فعلًا على بكسلات الكانفس', after.top[3] > 200 && after.bottom[3] > 200 && d > 30, `d=${d}`);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/420-m-gradient.png' });

await page.evaluate(() => document.querySelector('#mgrad-clear').click());
await wait(700);
const cleared = await sample();
check('«بدون تدرج» بيرجّع الخلفية شفافة', cleared.top[3] === 0 && cleared.bottom[3] === 0);

// the other tabs still work after the new one
await page.evaluate(() => [...document.querySelectorAll('.mep-tab')].find((b) => b.textContent.trim() === 'تعديل')?.click());
await wait(500);
const adjustRows = await page.evaluate(() => document.querySelectorAll('.madjust').length);
check('تاب التعديل لسه شغال', adjustRows >= 2, String(adjustRows));
await page.evaluate(() => [...document.querySelectorAll('.mep-tab')].find((b) => b.textContent.trim() === 'فلاتر')?.click());
await wait(400);
const chips = await page.evaluate(() => document.querySelectorAll('[data-flt]').length);
check('تاب الفلاتر لسه شغال', chips > 3, String(chips));
// the timeline tab works on the phone too
const tlTab = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('.mep-tab')].find((b) => b.textContent.trim() === 'خط زمني');
  if (btn) btn.click();
  return !!btn;
});
await wait(600);
const tlState = await page.evaluate(() => ({
  frames: document.querySelectorAll('[data-mframe]').length,
  add: !!document.querySelector('#mtl-add'),
  play: !!document.querySelector('#mtl-play')
}));
check('تاب «خط زمني» موجود على الموبايل وشغال', tlTab && tlState.frames >= 1 && tlState.add && tlState.play, JSON.stringify(tlState));
await page.evaluate(() => document.querySelector('#mtl-add').click());
await wait(600);
const tlFrames = await page.evaluate(() => document.querySelectorAll('[data-mframe]').length);
check('إضافة إطار من الموبايل شغالة', tlFrames >= 2, `${tlFrames} frames`);

// Discover opens our real template library (not a placeholder)
await page.evaluate(() => document.querySelector('[data-nav="discover"]').click());
await wait(700);
const discover = await page.evaluate(() => ({
  sheetOpen: !!document.querySelector('.sheet.open, .sheet[data-open="true"], #sheet.open') || !!document.querySelector('#tpl-grid, .tpl-grid'),
  templates: document.querySelectorAll('.tpl, [data-tpl], .mtpl').length
}));
check('«استكشاف» بيفتح مكتبة القوالب الحقيقية', discover.templates >= 4, `${discover.templates} templates`);
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
