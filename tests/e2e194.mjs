// Mobile layout check for the two new on-device panels: on a phone viewport the OCR panel must
// still extract real text, and its buttons must be reachable (not off-screen, not clipped).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile194-')), protocolTimeout: 300000 });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(1200);

const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const blob = await (await fetch('./tests/fixtures/mobile-layers-121.png')).blob();
  const url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(blob); });
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  store.addImageLayer(url, img.naturalWidth, img.naturalHeight, 'نص عربي');
  return { w: img.naturalWidth };
});
check('طبقة صورة على موبايل', setup.w > 200, String(setup.w));

await page.evaluate(() => window.__pixexls.ui.openSheet('ocr'));
await wait(800);
const box = await page.evaluate(() => {
  const run = document.querySelector('#ocr-run');
  const text = document.querySelector('#ocr-text');
  if (!run || !text) return null;
  const r = run.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, textH: text.getBoundingClientRect().height };
});
check('اللوحة بتفتح على موبايل والزرار في الشاشة', !!box && box.w > 80 && box.x >= 0 && box.x + box.w <= box.vw + 1, box ? `${Math.round(box.w)}px @${Math.round(box.x)} من ${box.vw}` : 'مفيش');
check('الزرار ارتفاعه كفاية للمس (≥ ٣٢px)', !!box && box.h >= 32, box ? `${Math.round(box.h)}px` : '');

await page.click('#ocr-run');
await page.waitForFunction(() => {
  const s = document.querySelector('#ocr-status');
  return s && /\d+ms/.test(s.textContent || '');
}, { timeout: 200000, polling: 250 });
const out = await page.evaluate(() => ({
  text: document.querySelector('#ocr-text').value,
  status: document.querySelector('#ocr-status').textContent
}));
const tight = (s) => String(s || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/\s+/g, '');
check('OCR اشتغل على الموبايل', tight(out.text).length > 40, `${tight(out.text).length} حرف`);
console.log('\n' + out.status);

await page.evaluate(() => document.querySelector('#ocr-text')?.scrollIntoView({ block: 'center' }));
await wait(400);
await page.screenshot({ path: '/downloads/ocr-mobile-138.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
