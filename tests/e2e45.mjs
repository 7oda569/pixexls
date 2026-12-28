import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5v E2E: crash recovery banner (req. 122).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile45-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// clean boot: no banner
check('مفيش بانر استرجاع في تشغيل نظيف', !(await page.evaluate(() => !!document.getElementById('recovery-banner'))));

// paint something so the autosave has real content, then wait for the save
await page.click('[data-tool="brush"]');
await wait(200);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.35, box.y + box.h * 0.4);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.6, box.y + box.h * 0.6, { steps: 15 });
await page.mouse.up();
await wait(1800);
const painted = await page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
  return n;
});
check('في محتوى محفوظ', painted > 200, `${painted} px`);

// simulate a crash: the flag is set at the start of the next document, before boot()
// (a real crash never runs beforeunload, so the "open" marker survives)
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('pixexls:session', 'open'); } catch (e) { /* private mode */ } });
await page.reload({ waitUntil: 'networkidle2' });
await wait(2000);
const banner = await page.evaluate(() => {
  const el = document.getElementById('recovery-banner');
  return el ? { text: el.textContent.trim().slice(0, 60), buttons: [...el.querySelectorAll('.rb-btn')].map((b) => b.textContent.trim()) } : null;
});
check('بانر الاسترجاع ظهر بعد إغلاق غير نظيف', !!banner, banner ? banner.text : 'none');
check('فيه زرار استرجاع وزرار بداية جديدة', !!banner && banner.buttons.length === 2, banner ? banner.buttons.join(' | ') : '');
await page.screenshot({ path: '/workspace/pixexls/tests/shots/510-recovery.png' });

const kept = await page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
  return n;
});
check('الرسم رجع تلقائي مع البانر', kept > 200, `${kept} px`);

await page.click('#rb-restore');
await wait(400);
check('زرار الاسترجاع بيقفل البانر ويسيب التصميم', await page.evaluate(() => !document.getElementById('recovery-banner') && true));

// fresh start path (the new-document hook above still marks the session unclean)
await page.reload({ waitUntil: 'networkidle2' });
await wait(2000);
await page.evaluate(() => document.querySelector('#rb-fresh')?.click());
await wait(700);
const fresh = await page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
  return { pixels: n, banner: !!document.getElementById('recovery-banner') };
});
check('«بداية جديدة» بتفتح مستند فاضي وتقفل البانر', fresh.pixels < 50 && !fresh.banner, JSON.stringify(fresh));
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
