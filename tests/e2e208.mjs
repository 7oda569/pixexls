// Text styles in the real panel: save the typography of one text layer, apply it to another, keep
// it after a reload. Content and position must not travel with the style.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile208-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

// a styled title layer and a plain second one
const ids = await page.evaluate(() => {
  const { store } = window.__pixexls;
  try { localStorage.removeItem('pixexls.textStyles.v1'); } catch {}
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const a = store.addLayer('text', { name: 'عنوان', text: 'عنوان كبير' });
  store.updateLayer(a.id, { font: 'Amiri', size: 120, color: '#e8b464', align: 'right', direction: 'rtl', lineHeight: 1.6, letterSpacing: 3 }, { label: 'setup' });
  const b = store.addLayer('text', { name: 'نص تاني', text: 'نص تاني' });
  store.updateLayer(b.id, { font: 'Cairo', size: 40, color: '#ffffff', align: 'center', lineHeight: 1.2, letterSpacing: 0 }, { label: 'setup' });
  return { a: a.id, b: b.id };
});

const openText = async (id) => {
  await page.evaluate((layerId) => window.__pixexls.ui.openSheet('text', { layerId }), id);
  await wait(600);
};

await openText(ids.a);
const panel = await page.evaluate(() => ({
  group: !!document.querySelector('#txt-styles'),
  saveBtn: !!document.querySelector('#txt-style-save'),
  empty: /مفيش ستايلات/.test(document.querySelector('#txt-style-list')?.textContent || '')
}));
check('قسم ستايلات النص موجود وفاضي', panel.group && panel.saveBtn && panel.empty, JSON.stringify(panel));

await page.evaluate(() => {
  document.querySelector('#txt-style-name').value = 'عنوان رئيسي';
  document.querySelector('#txt-style-save').click();
});
await wait(600);
const saved = await page.evaluate(() => ({
  chips: [...document.querySelectorAll('[data-style-apply]')].map((b) => b.textContent.trim()),
  stored: JSON.parse(localStorage.getItem('pixexls.textStyles.v1') || '[]')
}));
check('الستايل اتحفظ وظهر', saved.chips.includes('عنوان رئيسي') && saved.stored.length === 1, saved.chips.join(','));
check('الستايل فيه الخط والمقاس مش النص', saved.stored[0]?.style?.font === 'Amiri' && saved.stored[0]?.style?.size === 120 && !('text' in saved.stored[0].style),
  JSON.stringify(Object.keys(saved.stored[0]?.style || {})));

// apply it to the second layer
await openText(ids.b);
const before = await page.evaluate((id) => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.id === id);
  return { font: l.font, size: l.size, color: l.color, align: l.align, lineHeight: l.lineHeight, letterSpacing: l.letterSpacing, text: l.text, x: l.x };
}, ids.b);
await page.evaluate(() => document.querySelector('[data-style-apply]').click());
await wait(600);
const after = await page.evaluate((id) => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.id === id);
  return { font: l.font, size: l.size, color: l.color, align: l.align, lineHeight: l.lineHeight, letterSpacing: l.letterSpacing, text: l.text, x: l.x };
}, ids.b);
check('الستايل اتطبّق بالكامل على الطبقة التانية',
  after.font === 'Amiri' && after.size === 120 && after.color === '#e8b464' && after.align === 'right'
  && after.lineHeight === 1.6 && after.letterSpacing === 3,
  `${before.font}/${before.size} → ${after.font}/${after.size}`);
check('والمحتوى والمكان ما اتغيّروش', after.text === before.text && after.x === before.x, `"${after.text}" @${after.x}`);

// survives a reload
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);
await openText(ids.b);
const kept = await page.evaluate(() => [...document.querySelectorAll('[data-style-apply]')].map((b) => b.textContent.trim()));
check('الستايل فضل بعد إعادة التحميل', kept.includes('عنوان رئيسي'), kept.join(','));

// delete it
await page.evaluate(() => document.querySelector('[data-style-del]').click());
await wait(600);
const gone = await page.evaluate(() => ({
  chips: document.querySelectorAll('[data-style-apply]').length,
  stored: JSON.parse(localStorage.getItem('pixexls.textStyles.v1') || '[]').length
}));
check('الحذف شغال', gone.chips === 0 && gone.stored === 0, JSON.stringify(gone));

await page.screenshot({ path: '/downloads/text-styles-208.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
