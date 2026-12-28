// Phase 3c E2E: perspective correction (drag four corners, straighten the photo).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile13-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));

await page.evaluate(() => { document.querySelector('input[type=file]').id = 'import-input'; });
const input = await page.$('#import-input');
await input.uploadFile('/workspace/pixexls/tests/fixture4.png');
await new Promise((r) => setTimeout(r, 1200));

const layer = await page.evaluate(() => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.ops?.some((o) => o.type === 'image'));
  return l ? { id: l.id, x: l.x, y: l.y, w: l.w, h: l.h } : null;
});
check('skewed photo imported', !!layer && layer.w === 600, JSON.stringify(layer));

// start perspective mode and place the corners on the skewed quad
const started = await page.evaluate((l) => {
  const store = window.__pixexls.store;
  store.setActiveLayer(l.id);
  const res = store.startPerspective();
  const local = [{ x: 80, y: 60 }, { x: 520, y: 30 }, { x: 560, y: 420 }, { x: 60, y: 390 }];
  local.forEach((p, i) => store.movePerspCorner(i, { x: l.x + p.x, y: l.y + p.y }));
  return { ok: res.ok, quad: store.persp.quad.length };
}, layer);
check('perspective mode starts with four corners', started.ok && started.quad === 4, JSON.stringify(started));

await page.evaluate(() => window.__pixexls.ui.openSheet('perspective'));
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: `${SHOTS}/110-perspective-before.png` });

const applied = await page.evaluate(() => {
  const store = window.__pixexls.store;
  const res = store.applyPerspective();
  const warped = store.doc.layers.find((l) => l.name.includes('مصحّح'));
  return {
    ok: res.ok, width: res.width, height: res.height,
    layerName: warped ? warped.name : null,
    sourceHidden: store.doc.layers.find((l) => l.ops?.some((o) => o.type === 'image') && !l.visible) ? true : false
  };
});
check('apply produces a straightened layer', applied.ok && !!applied.layerName, JSON.stringify(applied));
check('warped layer has a sensible size', applied.width > 400 && applied.height > 300, `${applied.width}×${applied.height}`);
check('the original layer is hidden, not destroyed', applied.sourceHidden === true);

await new Promise((r) => setTimeout(r, 800));
const pixels = await page.evaluate(() => {
  const { view, store } = window.__pixexls;
  const warped = store.doc.layers.find((l) => l.name.includes('مصحّح'));
  const at = (fx, fy) => {
    const x = Math.round(warped.x + warped.w * fx);
    const y = Math.round(warped.y + warped.h * fy);
    const d = view.vctx.getImageData(x, y, 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
  };
  return { centre: at(0.5, 0.5), corner: at(0.12, 0.12), edge: at(0.85, 0.15) };
});
const isRed = (px) => px[0] > 150 && px[1] < 110 && px[3] > 200;
check('the straightened photo fills its rectangle with the red subject',
  isRed(pixels.centre) && isRed(pixels.corner) && isRed(pixels.edge), JSON.stringify(pixels));
await page.screenshot({ path: `${SHOTS}/111-perspective-after.png` });

await page.evaluate(() => window.__pixexls.ui.closeSheet());
await new Promise((r) => setTimeout(r, 300));
await page.click('#btn-undo');
await new Promise((r) => setTimeout(r, 600));
const undone = await page.evaluate(() => {
  const store = window.__pixexls.store;
  return { warped: store.doc.layers.some((l) => l.name.includes('مصحّح')), sourceVisible: store.doc.layers.find((l) => l.ops?.some((o) => o.type === 'image'))?.visible };
});
check('undo removes the warp and restores the original', undone.warped === false && undone.sourceVisible === true, JSON.stringify(undone));

check('no console/page errors in perspective pass', errors.length === 0, errors.slice(0, 4).join(' | '));
fs.writeFileSync(`${SHOTS}/results13.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
