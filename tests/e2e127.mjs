// Phase 11i E2E: the free generator stamps its mark in the corner and no parameter removes it
// (measured: nologo/model/referrer return the same bytes), so the app crops that strip away and
// says so in the panel.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile127-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const crop = await page.evaluate(async () => {
  const mk = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#777777';
    x.fillRect(0, 0, w, h);
    return c.toDataURL('image/png');
  };
  const store = window.__pixexls.store;
  const doc = store.doc;
  const layer = store.addImageLayer(mk(1024, 512), 1024, 512, 'stamped');
  store.coverLayer(layer.id);
  const beforeOp = { ...layer.ops.find((o) => o.type === 'image') };
  const r = store.cropWatermarkBand(layer.id);
  const op = layer.ops.find((o) => o.type === 'image');
  const txt = store.addLayer('text', { text: 'x' });
  const refused = store.cropWatermarkBand(txt.id);
  return { doc: { w: doc.width, h: doc.height }, beforeOp, r, op: { x: op.x, y: op.y, w: op.w, h: op.h }, refused, layerBox: { w: layer.w, h: layer.h } };
});
check('القص بيرجّع نجاح', crop.r.ok === true, JSON.stringify(crop.r));
check('الصورة بتتقص من تحت: القمة ملزوقة بالحد العلوي', crop.op.y === 0, String(crop.op.y));
check('والارتفاع زاد بنسبة الشريط (٥.٥٪) عشان الشريط يطلع بره', Math.abs(crop.op.h - crop.doc.h / 0.945) <= 2, `${crop.op.h} مقابل ${Math.round(crop.doc.h / 0.945)}`);
check('والنسبة محفوظة', Math.abs((crop.op.w / crop.op.h) - (crop.beforeOp.w / crop.beforeOp.h)) < 0.01, `${(crop.op.w / crop.op.h).toFixed(3)}`);
check('والشريط اللي فيه العلامة بقى تحت حد التصميم', crop.op.y + crop.op.h * 0.945 >= crop.doc.h - 1, `${Math.round(crop.op.y + crop.op.h * 0.945)} >= ${crop.doc.h}`);
check('والطبقة بقت بمقاس التصميم', crop.layerBox.w === crop.doc.w && crop.layerBox.h === crop.doc.h, JSON.stringify(crop.layerBox));
check('طبقة نص مابتتقصّش — رفض صريح', crop.refused.ok === false && crop.refused.reason === 'noImage', JSON.stringify(crop.refused));

// panel: note + button
const panel = await page.evaluate(async () => {
  const bytes = new Uint8Array([255, 216, 255, 0]);
  window.fetch = async () => ({ ok: true, status: 200, blob: async () => new Blob([bytes], { type: 'image/jpeg' }) });
  window.__pixexls.ui.openSheet('ai');
  await new Promise((r) => setTimeout(r, 400));
  const noteText = document.body.textContent;
  const before = document.querySelector('#ai-debrand').hidden;
  document.querySelector('#ai-prompt').value = 'a cup of coffee';
  document.querySelector('#ai-gen').click();
  await new Promise((r) => setTimeout(r, 900));
  const visible = !document.querySelector('#ai-debrand').hidden;
  document.querySelector('#ai-add').click();
  await new Promise((r) => setTimeout(r, 300));
  document.querySelector('#ai-debrand').click();
  await new Promise((r) => setTimeout(r, 300));
  const store = window.__pixexls.store;
  const last = [...store.doc.layers].reverse().find((l) => l.type === 'raster' && l.ops?.some((o) => o.type === 'image'));
  const op = last.ops.find((o) => o.type === 'image');
  return { mentions: /Pollinations/.test(noteText), before, visible, opY: op.y, note: (document.querySelector('#ai-note') || {}).textContent || '' };
});
check('اللوحة بتقول صريح إن فيه علامة', panel.mentions === true, String(panel.mentions));
check('وزرار القص مخفي قبل التوليد وظاهر بعده', panel.before === true && panel.visible === true, `${panel.before}/${panel.visible}`);
check('والضغط عليه بيقص فعلاً (الصورة بقت من القمة)', panel.opY === 0 && /اتقص/.test(panel.note), `${panel.opY} · ${panel.note.slice(0, 30)}`);

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
