import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6q E2E: export + import round trips — the files the app writes must be
// real files, and what it reads back must keep the design intact.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile60-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// a small design with a shape, a text layer and a gradient background
const built = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { x: 120, y: 160, w: 300, h: 220, fill: '#8b5cf6', rotation: 12 }, { coalesce: false });
  const t = store.addLayer('text');
  store.updateLayer(t.id, { x: 150, y: 480, w: 420, h: 90, text: 'Pixexls تجربة', size: 54, fill: '#ffffff' }, { coalesce: false });
  return { layers: store.doc.layers.length, w: store.doc.width, h: store.doc.height };
});
check('التصميم جاهز للتصدير', built.layers === 2, `${built.layers} طبقة · ${built.w}×${built.h}`);

const files = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const engine = await import(`${location.pathname.replace(/[^/]*$/, '')}js/engines/export-engine.js`);
  const out = {};
  const read = async (blob) => {
    const buf = new Uint8Array(await blob.arrayBuffer());
    const head = [...buf.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
    let text = '';
    if (/svg|json|text/.test(blob.type)) text = await blob.text();
    return { bytes: blob.size, head, text };
  };
  out.png = await read((await engine.exportImage(store.doc, 'png')).blob);
  out.jpg = await read((await engine.exportImage(store.doc, 'jpg', 0.9)).blob);
  out.svg = await read((await engine.exportSvg(store.doc)).blob);
  out.psd = await read((await engine.exportPsd(store.doc)).blob);
  out.pdf = await read((await engine.exportPdf(store.doc)).blob);
  out.project = await read(engine.projectFileBlob(store.doc));
  return out;
});

check('PNG حقيقي (توقيع IHDR)', files.png.head.startsWith('89504e47') && files.png.bytes > 2000, `${files.png.bytes} بايت · ${files.png.head.slice(0, 8)}`);
check('JPEG حقيقي (توقيع JFIF)', files.jpg.head.startsWith('ffd8ff') && files.jpg.bytes > 1000, `${files.jpg.bytes} بايت`);
check('SVG فيه مستند وطبقات', /<svg[\s>]/.test(files.svg.text) && /<rect|<path|<text/.test(files.svg.text), `${files.svg.bytes} بايت`);
check('PSD حقيقي (8BPS)', files.psd.head.startsWith('38425053') && files.psd.bytes > 100, `${files.psd.bytes} بايت · ${files.psd.head.slice(0, 8)}`);
check('PDF حقيقي (%PDF)', files.pdf.head.startsWith('25504446') && files.pdf.bytes > 500, `${files.pdf.bytes} بايت`);
check('ملف المشروع JSON سليم', files.project.text.includes('"layers"') && files.project.text.includes('Pixexls تجربة'), `${files.project.bytes} بايت`);

// import: the project file comes back with the same design
const round = await page.evaluate(async (projectText) => {
  const { store } = window.__pixexls;
  const before = { layers: store.doc.layers.length, fill: store.doc.layers[0]?.fill, text: store.doc.layers[1]?.text, w: store.doc.width, h: store.doc.height };
  const r = await store.importProjectFile(projectText);
  const after = { layers: store.doc.layers.length, fill: store.doc.layers[0]?.fill, text: store.doc.layers[1]?.text, w: store.doc.width, h: store.doc.height };
  return { before, after, ok: r.ok, reason: r.reason };
}, files.project.text);
check('ملف المشروع اتحمّل تاني', round.ok === true, round.reason || 'ok');
check('نفس عدد الطبقات', round.after.layers === round.before.layers, `${round.before.layers} → ${round.after.layers}`);
check('اللون والنص رجعوا زي ما هما', round.after.fill === round.before.fill && round.after.text === round.before.text, `${round.after.fill} · ${round.after.text}`);
check('المقاس رجع زي ما هو', round.after.w === round.before.w && round.after.h === round.before.h, `${round.before.w}×${round.before.h} → ${round.after.w}×${round.after.h}`);

// importing a foreign PNG as a new layer
const imported = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#22d3ee'; ctx.fillRect(0, 0, 64, 64);
  const dataUrl = cv.toDataURL('image/png');
  const before = store.doc.layers.length;
  store.addImageLayer(dataUrl, 64, 64, 'probe');
  await new Promise((res) => setTimeout(res, 900));
  const last = store.doc.layers[store.doc.layers.length - 1];
  return { before, after: store.doc.layers.length, type: last?.type, w: last?.w, h: last?.h, bitmap: last?.bitmap?.width || 0 };
});
check('صورة PNG بتستورد كطبقة جديدة', imported.after === imported.before + 1 && imported.type === 'raster', JSON.stringify(imported));
check('الصورة المستوردة بمقاسها الحقيقي', imported.w === 64 && imported.h === 64, `${imported.w}×${imported.h}`);

// a broken project file is refused, not swallowed
const broken = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  const r = await store.importProjectFile('this is not a project file');
  return { before, after: store.doc.layers.length, ok: r.ok, reason: r.reason };
});
check('ملف مشروع تالف بيترفض برسالة', broken.ok === false && broken.after === broken.before, `${broken.reason} · ${broken.before}→${broken.after}`);

await page.screenshot({ path: '/workspace/pixexls/tests/shots/650-export-roundtrip.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
