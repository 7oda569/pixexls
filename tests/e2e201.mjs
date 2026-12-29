// Settings that travel by link. There is no account, so "sync between devices" used to mean
// carrying a file. A settings link carries the same payload in the URL hash: open it on the other
// device and the app asks before applying anything.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile201-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.ui, { timeout: 20000 });
await wait(900);

// --- sender side: one plugin installed, then the link from the settings panel ---
await page.evaluate(async () => {
  const mod = await import(new URL('js/engines/plugin-engine.js', document.baseURI).href);
  mod.installPlugin({
    id: 'link-demo', name: 'إضافة من لينك', version: '1.2', permissions: ['doc:read'],
    description: 'بتتثبت من ملف JSON', code: "pixexls.notify('من الإضافة')"
  });
  // colours travel with the rest of the settings
  const pal = await import(new URL('js/engines/palette.js', document.baseURI).href);
  pal.clearPalette();
  pal.addSwatch('#c81e5a');
  pal.addSwatch('#2f6fed');
  // text styles and effect presets ride along too
  const ts = await import(new URL('js/engines/text-styles.js', document.baseURI).href);
  ts.clearStyles();
  ts.saveStyle('عنوان', { font: 'Amiri', size: 96, color: '#e8b464' });
  const ep = await import(new URL('js/engines/effect-presets.js', document.baseURI).href);
  setPresetsOnly(ep);
  function setPresetsOnly(mod) {
    // only the saved presets travel; the three built-ins are code
    mod.setPresets([{ name: 'ظلي', effects: { shadow: { on: true, blur: 20 } } }]);
  }
});
await page.evaluate(() => window.__pixexls.ui.openSheet('settingsIO'));
await wait(700);
const link = await page.evaluate(async () => {
  const btn = document.querySelector('#st-link');
  if (!btn) return { error: 'no button' };
  btn.scrollIntoView({ block: 'center' });
  btn.click();
  await new Promise((r) => setTimeout(r, 700));
  const input = document.querySelector('#st-link-url');
  return {
    url: input?.value || '',
    note: document.querySelector('#st-link-note')?.textContent || '',
    visible: !!document.querySelector('#st-link-row') && !document.querySelector('#st-link-row').hidden
  };
});
check('زرار لينك الإعدادات موجود وبيطلع لينك', link.visible && /#s=/.test(link.url || ''), `${(link.url || '').length} حرف${link.error ? ' · ' + link.error : ''}`);
check('السطر بيقول طول اللينك', /حرف/.test(link.note), link.note.slice(0, 70));
await page.screenshot({ path: '/downloads/settings-link-201.png' });

// --- receiver side: a clean browser context, i.e. a different device ---
const ctx = await browser.createBrowserContext();
const other = await ctx.newPage();
await other.setCacheEnabled(false);
await other.setViewport({ width: 390, height: 844 });
other.on('pageerror', (e) => errors.push('other: ' + String(e).slice(0, 160)));
await other.goto(link.url, { waitUntil: 'networkidle2' });
await other.waitForFunction(() => window.__pixexls?.ui, { timeout: 20000 });
await wait(900);

const banner = await other.evaluate(() => {
  const el = document.querySelector('#settings-link-banner');
  return { there: !!el, text: el?.querySelector('#sl-text')?.textContent || '' };
});
check('الجهاز التاني بيسأل قبل ما يطبّق', banner.there && /أطبّقها/.test(banner.text), banner.text.slice(0, 60));
await other.screenshot({ path: '/downloads/settings-link-ask-201.png' });

await other.evaluate(() => document.querySelector('#sl-apply').click());
await wait(1200);
const applied = await other.evaluate(async () => {
  const text = document.querySelector('#sl-text')?.textContent || '';
  const mod = await import(new URL('js/engines/plugin-engine.js', document.baseURI).href);
  return { text, plugins: mod.listPlugins().map((p) => p.id), hash: location.hash };
});
check('التطبيق نجح وباين بالأرقام', /اتطبّق/.test(applied.text), applied.text.slice(0, 60));
check('الإضافة وصلت الجهاز التاني', applied.plugins.includes('link-demo'), applied.plugins.join(',') || 'مفيش');
const palette = await other.evaluate(async () => {
  const pal = await import(new URL('js/engines/palette.js', document.baseURI).href);
  return pal.readPalette();
});
check('وعينات الألوان وصلت معاهم', palette.includes('#c81e5a') && palette.includes('#2f6fed'), palette.join(',') || 'مفيش');
check('والسطر بيعدّ الألوان', /٢|2/.test(applied.text), applied.text.slice(0, 70));
const carried = await other.evaluate(async () => {
  const ts = await import(new URL('js/engines/text-styles.js', document.baseURI).href);
  const ep = await import(new URL('js/engines/effect-presets.js', document.baseURI).href);
  return { styles: ts.readStyles().map((x) => x.name), presets: ep.readPresets().map((x) => x.name) };
});
check('وستايلات النص والتأثيرات وصلت معاهم', carried.styles.includes('عنوان') && carried.presets.includes('ظلي'),
  `${carried.styles.join(',')} · ${carried.presets.join(',')}`);
check('الهاش اتشال بعد التطبيق', applied.hash === '', applied.hash || 'نضيف');

// a reload must not ask again
await other.reload({ waitUntil: 'networkidle2' });
await wait(900);
const again = await other.evaluate(() => !!document.querySelector('#settings-link-banner'));
check('إعادة التحميل مبقتش بتسأل تاني', again === false, String(again));

// --- a broken payload is refused by name, not applied ---
const bad = await ctx.newPage();
await bad.goto(`${BASE}/index.html#s=zzzznotarealpayload`, { waitUntil: 'networkidle2' });
await bad.waitForFunction(() => window.__pixexls?.ui, { timeout: 20000 });
await wait(800);
await bad.evaluate(() => document.querySelector('#sl-apply')?.click());
await wait(800);
const badText = await bad.evaluate(() => document.querySelector('#sl-text')?.textContent || '');
check('لينك تالف بيترفض بسبب مكتوب', /مرفوض/.test(badText), badText.slice(0, 60));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
