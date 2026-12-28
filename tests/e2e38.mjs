import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5o E2E: node editing on the selected path (add / remove / close).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile38-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

await page.click('[data-stab="paths"]');
await wait(400);
const none = await page.evaluate(() => ({
  add: document.querySelector('#path-add-node')?.disabled ?? null,
  del: document.querySelector('#path-del-node')?.disabled ?? null,
  close: document.querySelector('#path-close')?.disabled ?? null
}));
check('كل أزرار العُقد معطّلة قبل ما يكون فيه مسار', none.add === true && none.del === true && none.close === true, JSON.stringify(none));

// draw a real path with the pen
await page.evaluate(() => document.querySelector('#path-new').click());
await wait(300);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
for (const [px, py] of [[0.3, 0.3], [0.55, 0.35], [0.5, 0.6]]) {
  await page.mouse.click(box.x + box.w * px, box.y + box.h * py);
  await wait(150);
}
await wait(400);
const start = await page.evaluate(() => ({
  nodes: document.querySelector('[data-pathrow] .ch-val')?.textContent || '',
  add: document.querySelector('#path-add-node')?.disabled ?? null
}));
check('المسار اترسم بـ٣ عُقد', /3/.test(start.nodes), start.nodes);
check('زرار «عُقدة +» بقى مفعّل', start.add === false);

await page.click('#path-add-node');
await wait(500);
const added = await page.evaluate(() => document.querySelector('[data-pathrow] .ch-val')?.textContent || '');
check('إضافة عُقدة زوّدت العدد لـ٤', /4/.test(added), added);

await page.click('#path-del-node');
await wait(500);
const removed = await page.evaluate(() => document.querySelector('[data-pathrow] .ch-val')?.textContent || '');
check('حذف العُقدة رجّع العدد لـ٣', /3/.test(removed), removed);

const closeState = await page.evaluate(() => document.querySelector('#path-close')?.disabled ?? null);
check('زرار «إغلاق المسار» مفعّل لمسار ٣ عُقد', closeState === false);
await page.click('#path-close');
await wait(500);
const closed = await page.evaluate(() => ({
  closeDisabled: document.querySelector('#path-close')?.disabled ?? null,
  toast: document.querySelector('#toast, .toast')?.textContent || ''
}));
check('المسار اتقفل (الزرار اتعطّل)', closed.closeDisabled === true, closed.toast.slice(0, 30));

// undo works for node edits
await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control');
await wait(600);
const undone = await page.evaluate(() => document.querySelector('#path-close')?.disabled ?? null);
check('التراجع بيفتح المسار تاني', undone === false);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/440-path-nodes.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
