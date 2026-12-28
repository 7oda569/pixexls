import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5e E2E: the real Paths panel (vector path layers).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile28-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

const tab = await page.evaluate(() => {
  const b = document.querySelector('[data-stab="paths"]');
  return { exists: !!b, soon: b?.hasAttribute('data-soon') || false };
});
check('تاب المسارات موجود ومش معطّل', tab.exists && !tab.soon);

await page.click('[data-stab="paths"]');
await wait(500);
const emptyState = await page.evaluate(() => ({
  rows: document.querySelectorAll('[data-pathrow]').length,
  note: document.querySelector('#side-body .small-note')?.textContent || '',
  newBtn: !!document.querySelector('#path-new')
}));
check('قبل أي مسار: رسالة صريحة إن مفيش مسارات', emptyState.rows === 0 && /مفيش مسارات/.test(emptyState.note), emptyState.note.slice(0, 30));
check('زرار «مسار جديد (قلم)» موجود', emptyState.newBtn);

// draw a real path with the pen tool through the real canvas
await page.evaluate(() => document.querySelector('#path-new').click());
await wait(300);
const toolAfterNew = await page.evaluate(() => document.querySelector('[data-tool="pen"]')?.classList.contains('active') || document.body.dataset.tool || '');
const canvasBox = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const pts = [[0.35, 0.35], [0.6, 0.4], [0.55, 0.65], [0.35, 0.35]];
for (const [px, py] of pts) {
  await page.mouse.click(canvasBox.x + canvasBox.w * px, canvasBox.y + canvasBox.h * py);
  await wait(120);
}
await wait(400);
const afterDraw = await page.evaluate(() => ({
  rows: document.querySelectorAll('[data-pathrow]').length,
  names: [...document.querySelectorAll('[data-pathrow] .ch-name')].map((x) => x.textContent.trim()),
  nodes: [...document.querySelectorAll('[data-pathrow] .ch-val')].map((x) => x.textContent.trim())
}));
check('المسار المرسوم ظهر في اللوحة', afterDraw.rows >= 1, `${afterDraw.rows} rows`);
check('اللوحة بتكتب عدد العُقد الحقيقي', afterDraw.rows >= 1 && /\d/.test(afterDraw.nodes[0] || ''), afterDraw.nodes.join('|'));

// selecting from the panel selects the real layer
await page.evaluate(() => document.querySelector('[data-pathrow]').click());
await wait(300);
const selected = await page.evaluate(() => ({
  activeRow: document.querySelector('[data-pathrow]')?.classList.contains('active'),
  activeName: document.querySelector('#layer-list .layer-item.active .layer-name, #layer-list .layer-item.selected .layer-name')?.textContent?.trim() || ''
}));
check('الضغط على المسار بيحدّده', !!selected.activeRow);

// hide/show from the panel changes the layer
await page.evaluate(() => document.querySelector('[data-patheye]').click());
await wait(350);
const hidden = await page.evaluate(() => ({
  off: !document.querySelector('[data-pathrow] .ch-eye svg path[d^="M3 3l18 18"]') ? false : true
}));
check('زرار العين بيخفي المسار فعلًا', hidden.off);

await page.screenshot({ path: '/workspace/pixexls/tests/shots/360-paths.png' });

// delete from the panel
await page.evaluate(() => document.querySelector('[data-pathdel]').click());
await wait(400);
const afterDel = await page.evaluate(() => ({
  rows: document.querySelectorAll('[data-pathrow]').length,
  note: document.querySelector('#side-body .small-note')?.textContent || ''
}));
check('حذف المسار من اللوحة شغال', afterDel.rows === 0, `${afterDel.rows} rows`);

// other tabs still fine
await page.click('[data-stab="channels"]');
await wait(400);
const chRows = await page.evaluate(() => document.querySelectorAll('.ch-row').length);
check('تاب القنوات لسه شغال', chRows === 4, String(chRows));
await page.click('[data-stab="layers"]');
await wait(400);
const layerRows = await page.evaluate(() => document.querySelectorAll('#side-body .layer-item').length);
check('تاب الطبقات لسه شغال', layerRows > 0, String(layerRows));
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
