import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Dev audit (not a suite, not in run-batch): open every panel and click every enabled button once.
// Run it in chunks — SHEETS_LIST=export,layers OUT_FILE=/tmp/dead.jsonl node tests/audit-dead-buttons.mjs
// Known false positives when reading the output: a button that opens a modal (the modal lives
// outside #sheet-body), a file picker, a download, or a filter with zero matches all leave the
// snapshot unchanged. Verify those by hand before calling a button dead.
// A button counts as alive if clicking it changes something we can see: the panel,
// the document, a toast, localStorage, or the URL. Inert ones are printed by name.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ALL_SHEETS = ['about', 'adjust', 'ai', 'chat', 'doc', 'export', 'filters', 'layers', 'mask', 'perspective', 'plugins', 'prompt', 'settingsIO', 'shapes', 'share', 'shortcuts', 'templates', 'text', 'transform', 'versions'];
// Chunkable: pass a comma list to audit a few panels per run (a full sweep outruns one call).
const SHEETS = (process.env.SHEETS_LIST || '').split(',').map((s) => s.trim()).filter(Boolean);
if (!SHEETS.length) SHEETS.push(...ALL_SHEETS);

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxaudit-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1800);

// Instrument the things a button can legitimately do without touching the DOM:
// open a file picker, start a download, ask for confirmation, copy, open a tab.
await page.evaluate(() => {
  window.__audit = { file: 0, download: 0, confirm: 0, alert: 0, clipboard: 0, open: 0 };
  const fileClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () { if (this.type === 'file') window.__audit.file += 1; return fileClick.apply(this, arguments); };
  const anchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.download) window.__audit.download += 1; return anchorClick.apply(this, arguments); };
  const realConfirm = window.confirm;
  window.confirm = function () { window.__audit.confirm += 1; return true; };
  const realAlert = window.alert;
  window.alert = function () { window.__audit.alert += 1; };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    const w = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = (t) => { window.__audit.clipboard += 1; return w(t).catch(() => {}); };
  }
  const realOpen = window.open;
  window.open = function () { window.__audit.open += 1; return null; };
});

// A document with a shape and two frames, so panels that need content have it.
await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.addImageLayer('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 40, 40, 'demo');
  store.addFrame?.();
  try {
    const tl = store.addLayer('text', { text: 'نص تجريبي' });
    if (tl) store.bus.emit('layer:selected', tl.id);
  } catch (err) { /* the text panel will simply show its empty state */ }
  await new Promise((r) => setTimeout(r, 300));
});

const snap = () => page.evaluate(() => ({
  body: (document.getElementById('sheet-body') || {}).innerHTML || '',
  sheetTitle: (document.getElementById('sheet-title') || {}).textContent || '',
  doc: JSON.stringify(window.__pixexls.store.doc || {}),
  ls: Object.keys(localStorage).map((k) => `${k}:${(localStorage.getItem(k) || '').length}`).join('|'),
  toast: `${(document.getElementById('toast') || {}).textContent || ''}|${(document.getElementById('toast') || {}).hidden}`,
  layers: JSON.stringify(window.__pixexls.store.doc?.layers || []),
  acts: JSON.stringify(window.__audit || {})
}));

const dead = [];
let clicked = 0;
for (const sheet of SHEETS) {
  const labels = await page.evaluate(async (id) => {
    window.__pixexls.ui.openSheet(id);
    await new Promise((r) => setTimeout(r, 450));
    return [...document.querySelectorAll('#sheet-body button')]
      .filter((b) => !b.disabled && b.offsetParent !== null)
      // An option chip that is already selected has nothing to do when clicked again.
      .filter((b) => !(b.dataset.optKey && b.classList.contains('on')))
      .map((b, i) => ({ i, text: (b.textContent || '').trim().slice(0, 30), id: b.id || '' }));
  }, sheet);
  for (const btn of labels) {
    await page.evaluate((id) => window.__pixexls.ui.openSheet(id), sheet);
    await wait(200);
    const before = await snap();
    const clickedOk = await page.evaluate((idx) => {
      const list = [...document.querySelectorAll('#sheet-body button')]
      .filter((b) => !b.disabled && b.offsetParent !== null)
      .filter((b) => !(b.dataset.optKey && b.classList.contains('on')));
      const b = list[idx];
      if (!b) return false;
      b.click();
      return true;
    }, btn.i);
    if (!clickedOk) continue;
    clicked += 1;
    await wait(700);
    const after = await snap();
    const changed = before.body !== after.body || before.sheetTitle !== after.sheetTitle || before.doc !== after.doc
      || before.ls !== after.ls || before.toast !== after.toast || before.layers !== after.layers
      || before.acts !== after.acts;
    if (!changed) dead.push(`${sheet} › ${btn.id ? '#' + btn.id + ' ' : ''}${btn.text || '(بلا نص)'}`);
    await page.keyboard.press('Escape');
    await wait(80);
  }
}

import { appendFileSync } from 'node:fs';
console.log(`clicked ${clicked} buttons across ${SHEETS.length} panels: ${SHEETS.join(',')}`);
if (process.env.OUT_FILE) appendFileSync(process.env.OUT_FILE, JSON.stringify({ sheets: SHEETS, clicked, dead, errors: [...new Set(errors)] }) + '\n');
console.log(dead.length ? `INERT (${dead.length}):\n- ${dead.join('\n- ')}` : 'INERT: none');
if (errors.length) console.log(`page errors: ${[...new Set(errors)].join(' | ')}`);
await browser.close();
