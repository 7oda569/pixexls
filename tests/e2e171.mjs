// Layer style clipboard E2E: a look moves between layers — effects, blend, opacity, filters and
// adjustments — while the content, the name, the position and the text stay where they were.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile171-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const style = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  localStorage.removeItem('pixexls.layerStyle');
  s.layerStyleClipboard = null;
  const empty = s.pasteLayerStyle();
  const a = s.addLayer('shape');
  s.updateLayer(a.id, { name: 'مصدر', x: 200, y: 120, blend: 'multiply', opacity: 0.55 }, { coalesce: false });
  s.setActiveLayer(a.id);
  s.setLayerEffect(a.id, 'shadow', { on: true, blur: 33, dy: 21, opacity: 0.7 });
  s.setFilters({ blur: 4, grain: 0.3 });
  s.setAdjust({ brightness: 12, contrast: 8 });
  const b = s.addLayer('text');
  s.updateLayer(b.id, { name: 'هدف', x: 10, y: 20, text: 'كلام مهم' }, { coalesce: false });
  const copied = s.copyLayerStyle(a.id);
  s.setActiveLayer(b.id);
  const pasted = s.pasteLayerStyle([b.id]);
  const target = s.doc.layers.find((l) => l.id === b.id);
  const source = s.doc.layers.find((l) => l.id === a.id);
  return {
    emptyReason: empty.reason,
    copiedOk: copied.ok, fields: copied.fields,
    pastedOk: pasted.ok, count: pasted.count,
    blend: target.blend, opacity: target.opacity,
    shadowBlur: target.effects?.shadow?.blur, shadowDy: target.effects?.shadow?.dy, shadowOn: target.effects?.shadow?.on,
    blur: target.filters?.blur, grain: target.filters?.grain,
    brightness: target.adjust?.brightness, contrast: target.adjust?.contrast,
    text: target.text, name: target.name, x: target.x, y: target.y, type: target.type,
    sourceUntouched: source.blend === 'multiply' && source.effects?.shadow?.blur === 33
  };
});
check('لصق قبل أي نسخ بيرفض بسبب واضح', style.emptyReason === 'emptyClipboard', style.emptyReason);
check('نسخ الستايل نجح وبيسجّل الحقول', style.copiedOk && style.fields.length >= 4, style.fields.join(','));
check('الستايل اتلصق على الطبقة التانية', style.pastedOk && style.count === 1, String(style.count));
check('البلند والشفافية اتنقلوا', style.blend === 'multiply' && Math.abs(style.opacity - 0.55) < 0.001, `${style.blend} · ${style.opacity}`);
check('تأثير الظل اتنقل بقيمه', style.shadowOn === true && style.shadowBlur === 33 && style.shadowDy === 21, `blur ${style.shadowBlur} · dy ${style.shadowDy}`);
check('الفلاتر اتنقلت', style.blur === 4 && Math.abs(style.grain - 0.3) < 0.001, `blur ${style.blur} · grain ${style.grain}`);
check('والتعديلات اتنقلت', style.brightness === 12 && style.contrast === 8, `${style.brightness}/${style.contrast}`);
check('النص والمكان والاسم ما اتغيّروش', style.text === 'كلام مهم' && style.name === 'هدف' && style.x === 10 && style.y === 20 && style.type === 'text', `${style.name} · ${style.x},${style.y} · ${style.text}`);
check('والمصدر ما اتغيّرش', style.sourceUntouched === true, '');

const ui = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
  const copy = document.querySelector('#style-copy');
  const paste = document.querySelector('#style-paste');
  if (!copy || !paste) return { has: false };
  const before = JSON.parse(JSON.stringify(s.active.blend));
  copy.click();
  await new Promise((r) => setTimeout(r, 250));
  const stored = JSON.parse(localStorage.getItem('pixexls.layerStyle') || 'null');
  return { has: true, label: paste.textContent.trim(), storedFrom: stored?.from || '', before };
});
check('في زرّين نسخ ولصق للستايل في شيت الطبقات', ui.has === true, ui.label);
check('والنسخ من الشيت بيحفظ الستايل', ui.storedFrom === 'text' || ui.storedFrom === 'shape', ui.storedFrom);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
