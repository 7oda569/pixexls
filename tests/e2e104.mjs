import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9i E2E: the round trip a real user makes — save, reload, get it back, edit the
// text, export PDF/PSD/SVG — plus keyboard reach with a visible focus ring everywhere.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile104-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(800);

// 1) build, save, reload, and check the document comes back
const built = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.addLayer('text', { text: 'جملة قديمة', x: 120, y: 200 });
  store.addLayer('shape', { shape: 'rect', x: 300, y: 300, w: 120, h: 80 });
  await store.saveProject();
  return { layers: store.doc.layers.length };
});
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(1200);
const restored = await page.evaluate(() => {
  const d = window.__pixexls.store.doc;
  const t = d.layers.find((l) => l.type === 'text');
  return { layers: d.layers.length, text: t ? t.text : null };
});
check('المستند رجع بعد إعادة التحميل بنفس الطبقات', restored.layers === built.layers, `${built.layers} → ${restored.layers}`);
check('ونص الطبقة زي ما كان', restored.text === 'جملة قديمة', String(restored.text));

// 2) edit the existing text from its panel
const edited = await page.evaluate(async () => {
  const { store, ui } = window.__pixexls;
  const t = store.doc.layers.find((l) => l.type === 'text');
  ui.openSheet('text', { layerId: t.id });
  await new Promise((r) => setTimeout(r, 600));
  const box = document.querySelector('#txt-value');
  if (!box) return { ok: false };
  box.value = 'جملة جديدة بعد التعديل';
  box.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 500));
  return { ok: true, text: store.doc.layers.find((l) => l.id === t.id).text };
});
check('تعديل نص موجود بيشتغل', edited.ok && edited.text === 'جملة جديدة بعد التعديل', String(edited.text));
await page.keyboard.press('Escape');
await wait(300);

// 3) PDF, PSD and SVG all really produce a file
const exported = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const out = {};
  for (const fmt of ['pdf', 'psd', 'svg']) {
    try { out[fmt] = await store.exportTo(fmt, 0.92, { scale: 1, transparent: false }); }
    catch (err) { out[fmt] = 'error'; }
  }
  return out;
});
check('تصدير PDF بينتج ملف', /\.pdf$/.test(String(exported.pdf)), String(exported.pdf));
check('تصدير PSD بينتج ملف', /\.psd$/.test(String(exported.psd)), String(exported.psd));
check('تصدير SVG بينتج ملف', /\.svg$/.test(String(exported.svg)), String(exported.svg));

// 4) keyboard: every tab stop shows where you are
await page.evaluate(() => document.body.focus());
const stops = [];
for (let i = 0; i < 12; i++) {
  await page.keyboard.press('Tab');
  const info = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const ringOf = (node) => {
      const cs = getComputedStyle(node);
      return (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none';
    };
    return {
      label: (el.getAttribute('aria-label') || el.id || el.textContent || '').trim().slice(0, 20),
      ring: ringOf(el) || (el.parentElement ? ringOf(el.parentElement) : false)
    };
  });
  if (info) stops.push(info);
}
const blind = stops.filter((s) => !s.ring);
check('التنقل بالكيبورد بيوصل لعناصر فعلية', stops.length >= 8, `${stops.length} عنصر`);
check('كل عنصر بيبان مكانه (فوكس واضح)', blind.length === 0, blind.map((b) => b.label).join(' | '));
await page.screenshot({ path: 'tests/shots/1110-journey2.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
