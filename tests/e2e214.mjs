// «املأ الصندوق بالنص»: pick the largest size that still fits the layer's box, for long and short
// text alike, and keep it to one undo step.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile214-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

const long = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const layer = store.addLayer('text', { name: 'عنوان طويل', text: 'عنوان طويل أوي محتاج يتظبط على قد الصندوق' });
  store.updateLayer(layer.id, { x: 60, y: 60, w: 420, h: 180, size: 96, lineHeight: 1.2 }, { label: 'setup', coalesce: false });
  const mod = await import(new URL('js/engines/text-engine.js', document.baseURI).href);
  const before = mod.layoutText(store.doc.layers.find((l) => l.id === layer.id));
  const res = store.fitTextToBox(layer.id);
  const afterLayer = store.doc.layers.find((l) => l.id === layer.id);
  const after = mod.layoutText(afterLayer);
  return {
    id: layer.id, res, before: { size: 96, w: before.textWidth, h: before.textHeight },
    after: { size: afterLayer.size, w: after.textWidth, h: after.textHeight, box: { w: afterLayer.w, h: afterLayer.h } }
  };
});
check('النص الطويل كان طالع بره الصندوق', long.before.w > 412 || long.before.h > 172, JSON.stringify(long.before));
check('التظبيط صغّر المقاس', long.res.ok && long.after.size < 96, `${long.before.size} → ${long.after.size}px`);
check('وبعد التظبيط النص جوه الصندوق', long.after.w <= 412 && long.after.h <= 172,
  `${Math.round(long.after.w)}×${Math.round(long.after.h)} جوه ${long.after.box.w}×${long.after.box.h}`);
check('والنتيجة قريبة من أكبر مقاس ممكن', long.after.w > 300 || long.after.h > 140, `${Math.round(long.after.w)}×${Math.round(long.after.h)}`);

// one undo step brings the old size back
await page.keyboard.down('Control');
await page.keyboard.press('KeyZ');
await page.keyboard.up('Control');
await wait(500);
const undone = await page.evaluate((id) => window.__pixexls.store.doc.layers.find((l) => l.id === id).size, long.id);
check('تراجع واحد بيرجّع المقاس القديم', Math.round(undone) === 96, `${undone}px`);

// a short text in a big box grows
const short = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const layer = store.doc.layers.find((l) => l.type === 'text');
  store.updateLayer(layer.id, { text: 'أهلاً', size: 20 }, { label: 'setup', coalesce: false });
  const res = store.fitTextToBox(layer.id);
  const mod = await import(new URL('js/engines/text-engine.js', document.baseURI).href);
  const out = mod.layoutText(store.doc.layers.find((l) => l.id === layer.id));
  return { res, size: store.doc.layers.find((l) => l.id === layer.id).size, w: out.textWidth, h: out.textHeight };
});
check('النص القصير بيكبر ليملا الصندوق', short.res.ok && short.size > 20 && short.w <= 412, `${short.size}px · ${Math.round(short.w)}px عرض`);

// the panel button does the same and reports the numbers
// put the long text back at a size that does not fit, so the button has real work to do
await page.evaluate((id) => {
  const { store } = window.__pixexls;
  store.updateLayer(id, { text: 'عنوان طويل أوي محتاج يتظبط على قد الصندوق', size: 96 }, { label: 'reset', coalesce: false });
  window.__pixexls.ui.openSheet('text', { layerId: id });
}, long.id);
await wait(700);
const panel = await page.evaluate(() => ({ btn: !!document.querySelector('#txt-fit'), note: document.querySelector('#txt-fit-note')?.textContent || '' }));
check('الزرار موجود في لوحة النص', panel.btn, panel.note);
await page.evaluate(() => document.querySelector('#txt-fit').click());
await wait(600);
const afterClick = await page.evaluate((id) => ({
  size: Math.round(window.__pixexls.store.doc.layers.find((l) => l.id === id).size),
  note: document.querySelector('#txt-fit-note')?.textContent || ''
}), long.id);
check('والزرار بيظبط ويقول المقاس', /اتظبط: 96 →/.test(afterClick.note) && afterClick.size < 96, `${afterClick.size}px · ${afterClick.note}`);

// pressing it again is honest instead of silently doing nothing
await page.evaluate(() => document.querySelector('#txt-fit').click());
await wait(600);
const again = await page.evaluate(() => document.querySelector('#txt-fit-note')?.textContent || '');
check('لو مالي الصندوق خلاص بيقول كده', /مالي الصندوق/.test(again), again);

await page.screenshot({ path: '/downloads/text-fit-214.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
