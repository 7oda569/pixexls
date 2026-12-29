// Effect presets in the real panel: apply a built-in, save your own from a layer, put it on another
// layer, keep it after a reload, delete it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile209-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

const ids = await page.evaluate(() => {
  const { store } = window.__pixexls;
  try { localStorage.removeItem('pixexls.effectPresets.v1'); } catch {}
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const a = store.addLayer('shape', { shape: 'rect', name: 'شكل أول' });
  const b = store.addLayer('shape', { shape: 'rect', name: 'شكل تاني' });
  store.setActiveLayer(a.id);
  window.__pixexls.ui.openSheet('layers');
  return { a: a.id, b: b.id };
});
await wait(700);

const row = await page.evaluate(() => ({
  presets: [...document.querySelectorAll('[data-fx-preset]')].map((b) => b.textContent.trim()),
  saveBtn: !!document.querySelector('#fx-preset-save')
}));
check('الستايلات الجاهزة ظاهرة في لوحة الطبقات', row.presets.length === 3 && row.saveBtn, row.presets.join(' · '));

// apply the built-in soft shadow to the first layer
await page.evaluate(() => document.querySelector('[data-fx-preset="builtin-soft-shadow"]').click());
await wait(600);
const applied = await page.evaluate((id) => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.id === id);
  return l.effects && l.effects.shadow ? { on: l.effects.shadow.on, blur: l.effects.shadow.blur, dy: l.effects.shadow.dy, opacity: l.effects.shadow.opacity } : null;
}, ids.a);
check('الستايل الجاهز اتطبّق على الطبقة', applied && applied.on === true && applied.blur === 24 && applied.dy === 12,
  JSON.stringify(applied));

// save this layer's effects as my own preset
await page.evaluate(() => {
  document.querySelector('#fx-preset-name').value = 'ظلي المميز';
  document.querySelector('#fx-preset-save').click();
});
await wait(700);
const savedPreset = await page.evaluate(() => ({
  chips: [...document.querySelectorAll('[data-fx-preset]')].map((b) => b.textContent.trim()),
  stored: JSON.parse(localStorage.getItem('pixexls.effectPresets.v1') || '[]')
}));
check('ستايلي اتحفظ وظهر في الصف', savedPreset.chips.includes('ظلي المميز') && savedPreset.stored.length === 1, savedPreset.chips.join(' · '));

// apply my preset to the other layer
await page.evaluate((id) => {
  window.__pixexls.store.setActiveLayer(id);
  window.__pixexls.ui.openSheet('layers');
}, ids.b);
await wait(700);
await page.evaluate(() => {
  const chip = [...document.querySelectorAll('[data-fx-preset]')].find((b) => b.textContent.trim() === 'ظلي المميز');
  chip.click();
});
await wait(600);
const other = await page.evaluate((id) => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.id === id);
  return l.effects && l.effects.shadow ? { on: l.effects.shadow.on, blur: l.effects.shadow.blur } : null;
}, ids.b);
check('ستايلي اتطبّق على طبقة تانية', other && other.on === true && other.blur === 24, JSON.stringify(other));

// persists across a reload
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);
await page.evaluate(() => {
  window.__pixexls.ui.openSheet('layers');
});
await wait(700);
const afterReload = await page.evaluate(() => [...document.querySelectorAll('[data-fx-preset]')].map((b) => b.textContent.trim()));
check('ستايلي فضل بعد إعادة التحميل', afterReload.includes('ظلي المميز'), afterReload.join(' · '));

// delete it
await page.evaluate(() => {
  const chip = [...document.querySelectorAll('[data-fx-preset]')].find((b) => b.textContent.trim() === 'ظلي المميز');
  const wrap = chip.closest('span');
  wrap.querySelector('[data-fx-preset-del]').click();
});
await wait(700);
const gone = await page.evaluate(() => ({
  chips: [...document.querySelectorAll('[data-fx-preset]')].map((b) => b.textContent.trim()),
  stored: JSON.parse(localStorage.getItem('pixexls.effectPresets.v1') || '[]').length
}));
check('الحذف شغال والجاهزين فضلوا', !gone.chips.includes('ظلي المميز') && gone.stored === 0 && gone.chips.length === 3, gone.chips.join(' · '));

await page.evaluate(() => document.querySelector('#fx-presets')?.scrollIntoView({ block: 'center' }));
await wait(300);
await page.screenshot({ path: '/downloads/effect-presets-209.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
