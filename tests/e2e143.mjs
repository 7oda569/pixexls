// Text on a path E2E: a text layer follows a curve — the maths, the binding through the store, the
// pixels actually moving off the straight baseline, and taking it back off again.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile143-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const maths = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/text-path-engine.js', document.baseURI).href);
  const straight = [{ x: 0, y: 100, outX: 100, outY: 0 }, { x: 300, y: 100, inX: -100, inY: 0 }];
  const s = m.samplePath(straight);
  const mid = m.pointAt(s, 150);
  // a quarter-circle-ish curve: the tangent must turn
  const curve = [{ x: 0, y: 200, outX: 80, outY: 0 }, { x: 200, y: 0, inX: 0, inY: 80 }];
  const sc = m.samplePath(curve);
  const angles = sc.map((p) => p.angle);
  const words = m.layoutWordsAlongPath('one two three', s, (t) => t.length * 20);
  return {
    length: Math.round(m.pathLength(s)),
    mid: { x: Math.round(mid.x), y: Math.round(mid.y), angle: mid.angle },
    straightAngle: Math.abs(s[0].angle) < 0.01,
    curveTurns: Math.max(...angles) - Math.min(...angles) > 0.5,
    words: words.words.map((w) => w.word),
    overflow: words.overflow
  };
});
check('طول المسار بيتقاس صح', maths.length === 300, String(maths.length));
check('النص في النص بالظبط', maths.mid.x === 150 && maths.mid.y === 100, JSON.stringify(maths.mid));
check('المسار المستقيم زاويته صفر', maths.straightAngle === true, '');
check('والمنحني زاويته بتتغيّر', maths.curveTurns === true, '');
check('الكلمات بتتقسم على المسار', maths.words.join(',') === 'one,two,three', maths.words.join(','));
check('ومفيش تجاوز لو المسافة كفاية', maths.overflow === false, String(maths.overflow));

// Bind through the store: the text copies the path into its own space.
const bound = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  const pathLayer = s.addLayer('path', { name: 'قوس', x: 100, y: 300, w: 600, h: 300 });
  pathLayer.nodes = [
    { x: 0, y: 200, inX: 0, inY: 0, outX: 150, outY: 0 },
    { x: 400, y: 0, inX: -150, inY: 0, outX: 0, outY: 0 }
  ];
  s.commit('path');
  const text = s.addLayer('text', { text: 'مرحبا بكم في بيكسلز', x: 100, y: 380, w: 600, h: 200, size: 48, font: 'Cairo', color: '#111111' });
  s.commit('text');
  const before = text.canvas ? 'has' : 'none';
  const out = s.bindTextToPath(text.id, pathLayer.id);
  const after = s.doc.layers.find((l) => l.id === text.id);
  return { out, before, textId: text.id, box: { x: after.x, y: after.y, w: after.w, h: after.h }, nodes: (after.textPath || {}).nodes };
});
check('الربط بينجح', bound.out.ok === true && bound.out.nodes === 2, JSON.stringify(bound.out));
check('والمسار بيتنسخ لمساحة النص', bound.nodes && bound.nodes[0].x >= 20 && bound.nodes[0].y === bound.nodes[0].x + 200, JSON.stringify(bound.nodes && bound.nodes[0]));
check('والطبقة بتكبر تغطي المسار كله', bound.box.w >= 400 && bound.box.h >= 200, JSON.stringify(bound.box));

// The pixels move: on a curve the words are not all on one baseline.
const pixels = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => l.type === 'text');
  await new Promise((r) => setTimeout(r, 300));
  const re = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  const canvas = re.layerBitmap(layer);
  const ctx = canvas.getContext('2d');
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const rows = [];
  for (let y = 0; y < canvas.height; y += 1) {
    let count = 0;
    for (let x = 0; x < canvas.width; x += 1) if (data[(y * canvas.width + x) * 4 + 3] > 40) count += 1;
    if (count > 0) rows.push(y);
  }
  return { rowsUsed: rows.length, top: rows[0], bottom: rows[rows.length - 1], w: canvas.width, h: canvas.height };
});
check('البكسلات اترسمت على المسار', pixels.rowsUsed > 20, `${pixels.rowsUsed} صف`);
check('والكلمات مش على خط واحد (منحني)', pixels.bottom - pixels.top > 60, `${pixels.top}→${pixels.bottom}`);

const cleared = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const layer = s.doc.layers.find((l) => l.type === 'text');
  const out = s.clearTextPath(layer.id);
  return { out, still: !!s.doc.layers.find((l) => l.type === 'text').textPath };
});
check('وشيل المسار بيرجّع النص عادي', cleared.out.ok === true && cleared.still === false, JSON.stringify(cleared.out));

// The panel offers the action and says when there is no path.
const panel = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  s.addLayer('text', { text: 'نص', x: 40, y: 40, w: 400, h: 120, size: 40 });
  s.commit('t');
  window.__pixexls.ui.openSheet('text');
  await new Promise((r) => setTimeout(r, 600));
  return {
    hasBlock: !!document.querySelector('#tp-block'),
    hasBind: !!document.querySelector('#tp-bind'),
    note: document.querySelector('#tp-note')?.textContent || ''
  };
});
check('لوحة النص فيها «نص على مسار»', panel.hasBlock && panel.hasBind, '');
check('وبتقول مفيش مسار لو مفيش', /مفيش مسار/.test(panel.note), panel.note.slice(0, 50));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e143.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
