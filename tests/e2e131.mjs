// Phase 10 E2E: smart layer detection — a flat image is segmented in the browser, each element
// becomes a real layer with transparent surroundings at its original coordinates, the extracted
// layers are marked as approximations, and undo puts everything back.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile131-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

// A flat reference image: white ground, one black rectangle, one red circle.
const src = await page.evaluate(() => {
  const c = document.createElement('canvas');
  c.width = 600; c.height = 600;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 600, 600);
  x.fillStyle = '#111111'; x.fillRect(100, 100, 200, 120);
  x.fillStyle = '#d92b2b'; x.beginPath(); x.arc(450, 420, 70, 0, Math.PI * 2); x.fill();
  const url = c.toDataURL('image/png');
  const s = window.__pixexls.store;
  const layer = s.addImageLayer(url, 600, 600, 'مرجع');
  return { url, id: layer.id, x: layer.x, y: layer.y, count: s.doc.layers.length };
});
check('الصورة المرجعية اتحطت كطبقة', !!src.id, `id=${src.id}`);
check('وهي المحددة تلقائيًا', src.id === await page.evaluate(() => window.__pixexls.store.active?.id), '');

// The panel opens, finds the elements, and says what it measured.
const detect = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('extract');
  await new Promise((r) => setTimeout(r, 400));
  const title = (document.querySelector('.sheet-head, .sheet-title, h2')?.textContent || '').trim();
  const run = document.querySelector('#ex-run');
  run.click();
  for (let i = 0; i < 40; i += 1) {
    await new Promise((r) => setTimeout(r, 150));
    if (!document.querySelector('#ex-apply').hidden) break;
  }
  const rows = [...document.querySelectorAll('[data-el]')].map((c) => c.dataset.el);
  return {
    title,
    hasRun: !!run,
    status: document.querySelector('#ex-status').textContent,
    stats: document.querySelector('#ex-stats').textContent,
    rows: rows.length,
    listText: document.querySelector('#ex-list').textContent,
    map: !!document.querySelector('#ex-map img')?.src?.startsWith('data:image/png'),
    note: document.body.textContent.includes('OCR') || document.body.textContent.includes('مقروء النص')
  };
});
check('لوحة الطبقات الذكية بتفتح', detect.hasRun === true, detect.title);
check('الكشف بيلاقي عنصرين على الأقل', detect.rows >= 2, `${detect.rows} عنصر`);
check('وبيسمّي المستطيل مستطيل', /مستطيل/.test(detect.listText), (detect.listText.match(/مستطيل[^\n]{0,30}/) || [''])[0]);
check('وبيسمّي الدايرة بيضاوي', /بيضاوي/.test(detect.listText), '');
check('وبيعرض تغطية بالبكسل', /تغطية/.test(detect.stats), detect.stats.slice(0, 70));
check('وفيه خريطة للكشف', detect.map === true, '');
check('ومكتوب إن OCR مش موجود', detect.note === true, '');

// Convert: layers are created with transparent surroundings at the original coordinates.
const made = await page.evaluate(async () => {
  const before = window.__pixexls.store.doc.layers.length;
  document.querySelector('#ex-apply').click();
  await new Promise((r) => setTimeout(r, 800));
  const s = window.__pixexls.store;
  const created = s.doc.layers.filter((l) => l.approx === true);
  const rect = created.find((l) => /مستطيل/.test(l.name));
  const oval = created.find((l) => /بيضاوي/.test(l.name));
  const img = s.doc.layers.find((l) => l.name === 'مرجع' || l.name.startsWith('مرجع'));
  let centre = null, corner = null, size = null, ovalCentre = null, ovalCorner = null;
  if (rect && rect.canvas) {
    const ctx = rect.canvas.getContext('2d');
    const c = ctx.getImageData(Math.floor(rect.w / 2), Math.floor(rect.h / 2), 1, 1).data;
    const k = ctx.getImageData(0, 0, 1, 1).data;
    centre = [c[0], c[1], c[2], c[3]];
    corner = [k[0], k[1], k[2], k[3]];
    size = [rect.w, rect.h];
  }
  if (oval && oval.canvas) {
    const octx = oval.canvas.getContext('2d');
    const oc = octx.getImageData(Math.floor(oval.w / 2), Math.floor(oval.h / 2), 1, 1).data;
    const ok = octx.getImageData(1, 1, 1, 1).data;
    ovalCentre = [oc[0], oc[1], oc[2], oc[3]];
    ovalCorner = [ok[0], ok[1], ok[2], ok[3]];
  }
  return {
    ovalCentre, ovalCorner,
    before, after: s.doc.layers.length,
    created: created.length,
    names: created.map((l) => l.name),
    allApprox: created.length > 0 && created.every((l) => l.approx === true),
    rectX: rect ? rect.x - (img ? img.x : 0) : null,
    rectY: rect ? rect.y - (img ? img.y : 0) : null,
    size, centre, corner,
    sourceHidden: img ? img.visible === false : null,
    status: document.querySelector('#ex-status').textContent
  };
});
check('التحويل عمل طبقات فعلية', made.after > made.before, `${made.before} → ${made.after}`);
check('وفيهم الخلفية وكل عنصر', made.created >= 3, `${made.created} طبقة: ${made.names.join(' · ')}`);
check('وكلها معلّمة إنها تقريبية', made.allApprox === true, String(made.allApprox));
check('والمستطيل في مكانه الأصلي', made.rectX === 100 && made.rectY === 100, `(${made.rectX}, ${made.rectY})`);
check('ومقاسه زي الأصل', made.size && Math.abs(made.size[0] - 200) <= 4 && Math.abs(made.size[1] - 120) <= 4, JSON.stringify(made.size));
check('وسط المستطيل أسود معتّم', made.centre && made.centre[3] > 240 && made.centre[0] < 40, JSON.stringify(made.centre));
check('وسط الدايرة أحمر', made.ovalCentre && made.ovalCentre[3] > 240 && made.ovalCentre[0] > 150 && made.ovalCentre[1] < 90, JSON.stringify(made.ovalCentre));
check('وزاوية الـbounding box بتاعها شفافة — الـbox مش طبقة', made.ovalCorner && made.ovalCorner[3] === 0, JSON.stringify(made.ovalCorner));
check('والصورة الأصلية اتخفت مش اتمسحت', made.sourceHidden === true, String(made.sourceHidden));

// Undo puts the stack back.
const undone = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.undo();
  await new Promise((r) => setTimeout(r, 400));
  return { count: s.doc.layers.length, left: s.doc.layers.filter((l) => l.approx === true).length };
});
check('الـUndo بيرجّع كل حاجة', undone.left === 0, `${undone.count} طبقة، فاضل ${undone.left}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e131.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
