// Layer clipboard E2E: copy a layer on one page and paste it on another page and into another
// project — new ids, fresh name, no cached canvases travelling in the payload.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile158-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const across = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  localStorage.removeItem('pixexls.layerClipboard');
  store.layerClipboard = null;
  const emptyFirst = store.pasteLayers();
  const src = store.addLayer('shape');
  store.updateLayer(src.id, { name: 'لوجو', x: 40, y: 60 }, { coalesce: false });
  const before = store.doc.layers.length;
  const copied = store.copyLayersToClipboard([src.id]);
  const stored = JSON.parse(localStorage.getItem('pixexls.layerClipboard') || 'null');
  store.addPage();
  const pageIndex = store.doc.activePage;
  const onNewPageBefore = store.doc.layers.length;
  const pasted = store.pasteLayers();
  const onNewPage = store.doc.layers;
  const fresh = onNewPage.find((l) => l.id === pasted.ids?.[0]) || null;
  // a layer clone must not carry a cached canvas
  const payloadKeys = Object.keys(stored?.layers?.[0] || {});
  const carriesCanvas = payloadKeys.some((k) => k === 'canvas' || k === 'bitmap' || /Canvas$/.test(k));
  return {
    emptyReason: emptyFirst.reason || '',
    before, copiedOk: copied.ok, copiedCount: copied.count, storedLayers: stored?.layers?.length || 0, carriesCanvas,
    pageIndex, onNewPageBefore, pastedOk: pasted.ok, pastedCount: pasted.count,
    name: fresh?.name || '', sameId: fresh?.id === src.id, x: fresh?.x ?? null, y: fresh?.y ?? null,
    layersAfter: onNewPage.length
  };
});
check('لصق قبل أي نسخ بيرفض بسبب واضح', across.emptyReason === 'emptyClipboard', across.emptyReason);
check('نسخ طبقة بيحفظها في الكليبورد', across.copiedOk && across.copiedCount === 1 && across.storedLayers === 1, `${across.copiedCount} طبقة · ${across.storedLayers} في التخزين`);
check('الحمولة مالهاش كانفس مخزّن', across.carriesCanvas === false, '');
check('لصق في صفحة تانية بيزوّد طبقة', across.pastedOk && across.layersAfter === across.onNewPageBefore + 1, `${across.onNewPageBefore} → ${across.layersAfter} في صفحة ${across.pageIndex}`);
check('الطبقة الملصوقة ليها id جديد', across.sameId === false && !!across.name, across.name);
check('والمكان مزحلق ٢٤ بكسل', across.x === 64 && across.y === 84, `${across.x},${across.y}`);

const crossProject = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const { createDocument } = await import(new URL('js/engines/document-engine.js', document.baseURI).href);
  const other = createDocument({ width: 600, height: 600, name: 'مشروع تاني' });
  const payload = store.readLayerClipboard();
  const { importLayers } = await import(new URL('js/engines/layer-engine.js', document.baseURI).href);
  const created = importLayers(other, payload);
  const again = importLayers(other, payload);
  return { count: created.length, names: created.concat(again).map((l) => l.name), ids: created.map((l) => l.id), layers: other.layers.length };
});
check('النسخ بينقل لمشروع تاني', crossProject.count === 1 && crossProject.layers === 2, `${crossProject.count} نسخة · ${crossProject.layers} طبقات`);
check('الاسم بيتفرّد لو اتلصقت مرتين', crossProject.names[0] !== crossProject.names[1], crossProject.names.join(' / '));

const ui = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
  const paste = document.querySelector('#layer-paste');
  const copyBtn = document.querySelector('.layer-item [data-act="copy"]');
  const before = store.doc.layers.length;
  if (paste) paste.click();
  await new Promise((r) => setTimeout(r, 250));
  const afterPaste = store.doc.layers.length;
  return {
    hasPaste: !!paste, hasCopyBtn: !!copyBtn,
    pasteLabel: paste?.textContent?.trim() || '',
    before, afterPaste
  };
});
check('في زر نسخ في كل طبقة وزر لصق في الشيت', ui.hasPaste && ui.hasCopyBtn, ui.pasteLabel);
check('زر اللصق بيلصق فعلاً', ui.afterPaste === ui.before + 1, `${ui.before} → ${ui.afterPaste}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
