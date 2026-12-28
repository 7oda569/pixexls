import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Journey 2: save → reload → restore, edit existing text, export PDF/PSD, keyboard reach.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxj2-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(800);

// 1) build a document with a text layer, save it, then reload and see it come back
const built = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const t = store.addLayer('text', { text: 'جملة قديمة', x: 120, y: 200 });
  store.addLayer('shape', { shape: 'rect', x: 300, y: 300, w: 120, h: 80 });
  await store.saveProject();
  return { layers: store.doc.layers.length, textId: t.id, name: store.doc.name };
});
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(1200);
const restored = await page.evaluate(() => {
  const d = window.__pixexls.store.doc;
  const t = d.layers.find((l) => l.type === 'text');
  return { layers: d.layers.length, text: t ? t.text : null, name: d.name };
});

// 2) edit the existing text through the panel
const edited = await page.evaluate(async () => {
  const { store, ui } = window.__pixexls;
  const t = store.doc.layers.find((l) => l.type === 'text');
  if (!t) return { ok: false };
  ui.openSheet('text', { layerId: t.id });
  await new Promise((r) => setTimeout(r, 600));
  const box = document.querySelector('#txt-value');
  if (!box) return { ok: false, reason: 'noTextBox' };
  box.value = 'جملة جديدة بعد التعديل';
  box.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 500));
  return { ok: true, text: store.doc.layers.find((l) => l.id === t.id).text };
});

// 3) export PDF and PSD
const exports = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const out = {};
  for (const fmt of ['pdf', 'psd', 'svg']) {
    try {
      const r = await store.exportTo(fmt, 0.92, { scale: 1, transparent: false });
      out[fmt] = r;
    } catch (err) { out[fmt] = 'error: ' + String(err).slice(0, 60); }
  }
  return out;
});

// 4) keyboard reach: Tab through the toolbar and see whether focus lands on controls
await page.evaluate(() => document.body.focus());
const tabs = [];
for (let i = 0; i < 12; i++) {
  await page.keyboard.press('Tab');
  const info = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      label: (el.getAttribute('aria-label') || el.id || el.textContent || '').trim().slice(0, 22),
      visible: r.width > 0 && r.height > 0,
      // A focus ring may sit on the control itself or on its wrapper (a bare input
      // inside a styled box has no outline of its own).
      ring: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none'
        || (() => { const p = el.parentElement; if (!p) return false; const ps = getComputedStyle(p); return (ps.outlineStyle !== 'none' && parseFloat(ps.outlineWidth) > 0) || ps.boxShadow !== 'none'; })()
    };
  });
  if (info) tabs.push(info);
}
await page.screenshot({ path: 'tests/shots/1110-journey2.png' });
console.log(JSON.stringify({ built, restored, edited, exports, focusables: tabs.length, withoutRing: tabs.filter((t) => !t.ring).slice(0, 5), errors }, null, 1));
await browser.close();
