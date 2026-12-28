import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6x E2E: contextual suggestion chips on the phone editor.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile65-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1800);

// open the mobile editor panel
await page.evaluate(() => {
  const btn = document.getElementById('me-layers') || document.querySelector('[data-mtab]');
  if (btn) btn.click();
});
await wait(700);

const initial = await page.evaluate(() => {
  const bar = document.getElementById('m-suggest');
  return {
    exists: !!bar,
    hidden: bar?.hidden,
    chips: [...document.querySelectorAll('.m-sg')].map((b) => b.textContent.trim()),
    pageScroll: document.documentElement.scrollWidth <= window.innerWidth + 1
  };
});
check('شريط الاقتراحات موجود على الموبايل', initial.exists && !initial.hidden, initial.chips.join(' | '));
check('الصفحة مش بتسحب أفقي', initial.pageScroll, String(initial.pageScroll));

// it follows the selection like on the desktop
const afterSelect = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  if (!store.doc.layers.length) {
    const s = store.addLayer('shape');
    store.updateLayer(s.id, { x: 80, y: 80, w: 200, h: 200, fill: '#8b5cf6' }, { coalesce: false });
  }
  store.selectAll();
  await new Promise((r) => setTimeout(r, 500));
  return [...document.querySelectorAll('.m-sg')].map((b) => b.textContent.trim());
});
check('الاقتراحات بتتغير مع التحديد على الموبايل', afterSelect.some((t) => /املأ التحديد/.test(t)), afterSelect.join(' | '));

// a chip really runs on the phone
const ran = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  const chip = [...document.querySelectorAll('.m-sg')].find((b) => /التحديد لطبقة/.test(b.textContent));
  if (!chip) return { found: false };
  chip.click();
  await new Promise((r) => setTimeout(r, 700));
  return { found: true, before, after: store.doc.layers.length };
});
check('ضغط الشيب على الموبايل بينفّذ فعل حقيقي', ran.found && ran.after === ran.before + 1, JSON.stringify(ran));

const noOverflow = await page.evaluate(() => {
  const bar = document.getElementById('m-suggest');
  const panel = document.getElementById('mobile-editor-panel');
  const r = bar?.getBoundingClientRect();
  const p = panel?.getBoundingClientRect();
  return { barWidth: Math.round(r?.width || 0), panelWidth: Math.round(p?.width || 0), viewport: window.innerWidth, docWidth: document.documentElement.scrollWidth };
});
check('الشريط جوّه اللوحة ومش بيخرج برّه الشاشة', noOverflow.barWidth <= noOverflow.panelWidth + 1 && noOverflow.docWidth <= noOverflow.viewport + 1, JSON.stringify(noOverflow));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/700-m-suggest.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
