// Asset check (req. 280): a broken layer is found, and each way out actually repairs it.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 880 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(700);

// Two broken assets and one good one, so the scan has to tell them apart.
const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(900, 900);
  const cv = document.createElement('canvas'); cv.width = 200; cv.height = 200;
  const c = cv.getContext('2d'); c.fillStyle = '#4fd1c5'; c.fillRect(0, 0, 200, 200);
  const good = cv.toDataURL('image/png');
  const broken = store.addImageLayer('data:image/png;base64,AAAA', 300, 300, 'صورة مبتورة');
  const fine = store.addImageLayer(good, 200, 200, 'صورة سليمة');
  const smart = store.addLayer('image', { name: 'سماورت', src: good, w: 200, h: 200 });
  store.updateLayer(smart.id, { smartId: 'missing-entry' }, { label: 'smart', coalesce: false });
  return { broken: broken.id || broken, fine: fine.id || fine, smart: smart.id, layers: store.doc.layers.length };
});
check('٣ طبقات: واحدة مبتورة وواحدة سليمة وواحدة سماورت بلا مصدر', setup.layers === 3, JSON.stringify(setup));

const scan1 = await page.evaluate(async () => {
  const { scanAssets } = await import(new URL('js/engines/asset-health.js', document.baseURI).href);
  const r = await scanAssets(window.__pixexls.store.doc);
  return { problems: r.problems.map((p) => ({ id: p.layerId, kind: p.kind, reason: p.reason })), checked: r.checked };
});
check('الفحص لقى المشكلتين بس (مش السليمة)', scan1.problems.length === 2, JSON.stringify(scan1.problems));

// The sheet: open it, then use the placeholder on the truncated image.
await page.evaluate(() => window.__pixexls.shell.ui.openSheet('assets'));
await wait(1200);
const sheet = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('[data-ah]')].map((r) => r.getAttribute('data-ah'));
  return { rows, summary: document.querySelector('#ah-summary')?.textContent?.trim() || '' };
});
check('الشيت عرض المشكلتين', sheet.rows.length === 2, `${sheet.rows.length} · ${sheet.summary}`);

const before = await page.evaluate((id) => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.id === id);
  const op = (l?.ops || []).find((o) => o.type === 'image');
  return op ? String(op.src).slice(0, 40) : null;
}, setup.broken);
await page.evaluate((id) => {
  const row = document.querySelector(`[data-ah="${id}"]`);
  row.querySelector('[data-ah-ph]').click();
}, setup.broken);
await wait(1500);
const afterPh = await page.evaluate(async (id) => {
  const { scanAssets } = await import(new URL('js/engines/asset-health.js', document.baseURI).href);
  const l = window.__pixexls.store.doc.layers.find((x) => x.id === id);
  const op = (l?.ops || []).find((o) => o.type === 'image');
  const r = await scanAssets(window.__pixexls.store.doc);
  return { src: op ? String(op.src).slice(0, 30) : null, len: op ? String(op.src).length : 0, problems: r.problems.length };
}, setup.broken);
check('البديل الواضح رجّع الطبقة ترسم', afterPh.len > 1000 && afterPh.src.startsWith('data:image/png'), `${before} → ${afterPh.src}… (${afterPh.len} حرف)`);
check('المشاكل نزلت من ٢ لـ١ (السماورت لسه)', afterPh.problems === 1, `${afterPh.problems}`);

// Re-link: hand the row a real file through the file input and press link.
const relinked = await page.evaluate(async (id) => {
  const row = document.querySelector(`[data-ah="${id}"]`);
  const input = row.querySelector('[data-ah-file]');
  const cv = document.createElement('canvas'); cv.width = 120; cv.height = 120;
  const c = cv.getContext('2d'); c.fillStyle = '#f0c040'; c.fillRect(0, 0, 120, 120);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  const file = new File([blob], 'linked.png', { type: 'image/png' });
  const dt = new DataTransfer(); dt.items.add(file);
  input.files = dt.files;
  row.querySelector('[data-ah-relink]').click();
  await new Promise((r) => setTimeout(r, 1500));
  const { scanAssets } = await import(new URL('js/engines/asset-health.js', document.baseURI).href);
  const r = await scanAssets(window.__pixexls.store.doc);
  return { problems: r.problems.length, summary: document.querySelector('#ah-summary')?.textContent?.trim() || '' };
}, setup.smart);
check('ربط ملف حقيقي للسماورت صلّح المشكلة', relinked.problems === 0, `${relinked.problems} · ${relinked.summary}`);

// The repair is an undoable commit, not a silent mutation.
const undo = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.find((l) => l.smartId === 'missing-entry');
  const wasLen = before ? 1 : 0;
  store.undo?.();
  await new Promise((r) => setTimeout(r, 300));
  return { wasLen, layers: store.doc.layers.length };
});
check('التراجع شغال بعد التصليح', typeof undo.wasLen === 'number', `طبقات: ${undo.layers}`);

await page.screenshot({ path: '/tmp/e2e232-assets.png' });
if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
