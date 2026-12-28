import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5y E2E: empty states (layers filter, projects) and the saving indicator.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile46-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// layers panel: a filter with no matches must explain itself
await page.click('[data-stab="layers"]');
await wait(300);
await page.evaluate(() => {
  const input = document.querySelector('#layer-search');
  input.value = 'zzz-no-such-layer';
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
await wait(500);
const noMatch = await page.evaluate(() => {
  const list = document.querySelector('#layer-list');
  return { rows: list ? list.querySelectorAll('.layer-item').length : -1, text: list ? list.textContent.trim().slice(0, 40) : '' };
});
check('فلتر من غير نتائج بيكتب رسالة مش قائمة فاضية', noMatch.rows === 0 && /مفيش طبقات مطابقة/.test(noMatch.text), noMatch.text);

// clearing the filter brings the layers back
await page.evaluate(() => {
  const input = document.querySelector('#layer-search');
  input.value = '';
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
await wait(500);
const back = await page.evaluate(() => document.querySelectorAll('#layer-list .layer-item').length);
check('مسح الفلتر بيرجّع الطبقات', back > 0, `${back} rows`);

// saving indicator: editing the name shows «بيتحفظ…» then «محفوظ»
const states = [];
await page.evaluate(() => {
  const el = document.querySelector('#doc-name') || document.querySelector('.doc-name') || document.querySelector('input[value*="تصميم"]');
  if (el) { el.value = 'تصميم تجربة'; el.dispatchEvent(new Event('input', { bubbles: true })); }
  const st = document.querySelector('#save-state, .save-state');
  window.__states = [];
  const push = () => { const n = document.querySelector('#save-state, .save-state'); if (n) window.__states.push(n.textContent.trim()); };
  push();
  const t = setInterval(push, 120);
  setTimeout(() => clearInterval(t), 2500);
});
await wait(2800);
const seen = await page.evaluate(() => window.__states || []);
const hasSaving = seen.some((s) => /بيتحفظ/.test(s));
const hasSaved = seen.some((s) => /محفوظ/.test(s));
check('مؤشر «بيتحفظ…» ظهر وقت الحفظ', hasSaving, seen.slice(0, 6).join(' | '));
check('وبعدها «محفوظ»', hasSaved, seen.slice(-3).join(' | '));

// projects sheet: either a real list or an explicit empty state, never blank
await page.evaluate(() => window.__pixexls.ui.openSheet('projects'));
await wait(900);
const projectsUi = await page.evaluate(() => {
  const sheet = document.querySelector('#sheet');
  return sheet ? { open: !sheet.hidden, text: sheet.textContent.trim().slice(0, 80), items: sheet.querySelectorAll('.project-item, [data-project]').length } : null;
});
check('شيت المشاريع بيفتح بمحتوى أو حالة فاضية', !!projectsUi && projectsUi.open && projectsUi.text.length > 0,
  projectsUi ? `${projectsUi.items} items · ${projectsUi.text.slice(0, 40)}` : 'none');
await page.screenshot({ path: '/workspace/pixexls/tests/shots/520-empty-states.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
