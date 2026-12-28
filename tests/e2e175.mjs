// Cover / contain E2E: a photo layer can be made to fill the document or to fit inside it, and the
// numbers say exactly how big it ends up.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile175-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const fits = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const docW = s.doc.width, docH = s.doc.height;
  const src = document.createElement('canvas');
  src.width = 400; src.height = 1000;
  src.getContext('2d').fillRect(0, 0, 400, 1000);
  const layer = s.addImageLayer(src.toDataURL('image/png'), 400, 1000, 'صورة طويلة');
  s.setActiveLayer(layer.id);
  await new Promise((r) => setTimeout(r, 300));
  const cover = s.fitLayerToCanvas('cover', layer.id);
  const afterCover = { sx: layer.scaleX, sy: layer.scaleY, x: layer.x, y: layer.y, drawnW: Math.round(layer.w * layer.scaleX), drawnH: Math.round(layer.h * layer.scaleY) };
  const contain = s.fitLayerToCanvas('contain', layer.id);
  const afterContain = { sx: layer.scaleX, sy: layer.scaleY, x: layer.x, y: layer.y, drawnW: Math.round(layer.w * layer.scaleX), drawnH: Math.round(layer.h * layer.scaleY) };
  return { docW, docH, cover, afterCover, contain, afterContain };
});
check('«غطّي» بيملأ العرض والطول', fits.afterCover.drawnW >= fits.docW - 1 && fits.afterCover.drawnH >= fits.docH - 1, `${fits.afterCover.drawnW}×${fits.afterCover.drawnH} على ${fits.docW}×${fits.docH}`);
check('«غطّي» بيوسّط الطبقة', fits.afterCover.x === Math.round((fits.docW - 400) / 2) && fits.afterCover.y === Math.round((fits.docH - 1000) / 2), `${fits.afterCover.x},${fits.afterCover.y}`);
check('«احتوي» بيدخّل الطبقة كلها', fits.afterContain.drawnW <= fits.docW + 1 && fits.afterContain.drawnH <= fits.docH + 1, `${fits.afterContain.drawnW}×${fits.afterContain.drawnH}`);
check('«احتوي» بيسيب الطول هو المحدد للصورة الطويلة', Math.abs(fits.afterContain.drawnH - fits.docH) <= 1 && fits.afterContain.sx === fits.afterContain.sy, `${fits.afterContain.drawnH} · ${fits.afterContain.sx}`);
check('المقاس محسوب بالظبط (cover = 1080/400)', Math.abs(fits.afterCover.sx - Math.max(fits.docW / 400, fits.docH / 1000)) < 0.002, String(fits.afterCover.sx));

const edges = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const empty = s.addLayer('raster');
  s.updateLayer(empty.id, { w: 0, h: 0 }, { coalesce: false });
  const res = s.fitLayerToCanvas('cover', empty.id);
  const none = s.fitLayerToCanvas('cover', 'layer-does-not-exist');
  return { emptyReason: res.reason, noneReason: none.reason };
});
check('طبقة من غير مقاس بترفض بسبب واضح', edges.emptyReason === 'noPixels', edges.emptyReason);
check('طبقة مش موجودة بترفض بسبب واضح', edges.noneReason === 'noLayer', edges.noneReason);

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const real = s.doc.layers.find((l) => l.name === 'صورة طويلة');
  s.setActiveLayer(real.id);
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
  const cover = document.querySelector('#layer-cover');
  const contain = document.querySelector('#layer-contain');
  if (!cover || !contain) return { has: false };
  const before = { sx: s.active.scaleX };
  cover.click();
  await new Promise((r) => setTimeout(r, 250));
  const afterCover = s.active.scaleX;
  contain.click();
  await new Promise((r) => setTimeout(r, 250));
  return { has: true, coverLabel: cover.textContent.trim(), containLabel: contain.textContent.trim(), before: before.sx, afterCover, afterContain: s.active.scaleX };
});
check('في زرّين غطّي/احتوي في شيت الطبقات', ui.has === true, `${ui.coverLabel} · ${ui.containLabel}`);
check('والزرّين بيغيّروا المقاس فعلاً', ui.afterCover !== ui.before && ui.afterContain !== ui.afterCover, `${ui.before} → ${ui.afterCover} → ${ui.afterContain}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
