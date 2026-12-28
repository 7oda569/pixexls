import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8g E2E: share links — the design really travels inside the URL.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile79-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. the share button opens a real panel
await page.click('#btn-share');
await wait(400);
const panel = await page.evaluate(() => ({
  open: !document.getElementById('sheet').hidden,
  title: document.getElementById('sheet-title').textContent.trim(),
  hasMake: !!document.querySelector('#sh-make'),
  hasPng: !!document.querySelector('#sh-png')
}));
check('زر المشاركة بيفتح لوحة مشاركة حقيقية', panel.open && panel.hasMake && panel.hasPng, panel.title);

// 2. build a design with text and shapes, then make a link
const made = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.doc.name = 'تصميم مشاركة';
  const before = store.doc.layers.length;
  store.addLayer('shape', { shape: 'rect', x: 120, y: 140, w: 300, h: 200, fill: '#22d3ee' });
  store.addLayer('text', { text: 'مشاركة حقيقية' });
  const { buildShareLink } = await import(new URL('js/engines/share-link.js', location.href).href);
  const r = await buildShareLink(store.doc);
  return { url: r.url, length: r.length, tooLong: r.tooLong, layers: store.doc.layers.length, before };
});
check('اللينك بيتبني وبيشيل التصميم', made.url.includes('#d=') && made.length > 40, `${made.length} حرف`);
check('التصميم فيه طبقة زيادة قبل اللينك', made.layers === made.before + 2, `${made.before} → ${made.layers}`);

// 3. the panel shows the link in a copyable field
const field = await page.evaluate(() => {
  document.querySelector('#sh-make').click();
  return new Promise((res) => setTimeout(() => {
    const input = document.querySelector('#sh-link');
    const note = document.querySelector('#sh-size');
    res({ hidden: document.querySelector('#sh-link-row').hidden, value: input.value.slice(0, 60), len: input.value.length, note: note.textContent.trim() });
  }, 500));
});
check('اللينك بيظهر في خانة جاهزة للنسخ', !field.hidden && field.value.includes('#d='), field.note.slice(0, 40));

// 4. opening the link in a fresh browser context really loads the design
const viewer = await browser.createBrowserContext();
const p2 = await viewer.newPage();
const errs2 = [];
p2.on('pageerror', (e) => errs2.push(String(e).slice(0, 160)));
await p2.setViewport({ width: 1440, height: 900 });
await p2.goto(made.url, { waitUntil: 'networkidle2' });
await wait(2000);
const opened = await p2.evaluate(() => {
  const { store } = window.__pixexls;
  return {
    name: store.doc.name,
    layers: store.doc.layers.length,
    kinds: store.doc.layers.map((l) => l.type),
    hash: location.hash,
    toast: (document.getElementById('toast')?.textContent || '').trim()
  };
});
check('اللينك بيفتح التصميم على متصفح تاني', opened.name === 'تصميم مشاركة' && opened.layers === made.layers, `${opened.name} · ${opened.layers} طبقة`);
check('الطبقات نفسها وصلت (شكل + نص)', opened.kinds.includes('shape') && opened.kinds.includes('text'), opened.kinds.join(','));
check('الهاش بيتنضّف بعد التحميل', opened.hash === '', `"${opened.hash}"`);
check('فيه تنبيه إن التصميم اتفتح من لينك', opened.toast.length > 0, opened.toast.slice(0, 40));
check('مفيش أخطاء صفحة عند المستلم', errs2.length === 0, errs2.slice(0, 2).join(' | '));

// 5. the shared copy is a new project, not an overwrite
const saved = await p2.evaluate(async () => {
  const { store } = window.__pixexls;
  const { storage } = await import(new URL('js/engines/storage-engine.js', location.href).href);
  const list = await storage.list();
  return { id: store.doc.id, count: list.length, names: list.map((r) => r.name) };
});
check('النسخة المشتركة بتتحفظ كمشروع مستقل', saved.count >= 1 && saved.names.includes('تصميم مشاركة'), `${saved.count} مشروع`);

// 6. a corrupt link is refused honestly and the app still boots
const p3 = await viewer.newPage();
const errs3 = [];
p3.on('pageerror', (e) => errs3.push(String(e).slice(0, 160)));
await p3.setViewport({ width: 1440, height: 900 });
await p3.goto(`${BASE}/index.html#d=zNOTAREALPAYLOAD`, { waitUntil: 'networkidle2' });
await wait(2000);
const bad = await p3.evaluate(() => ({
  hasDoc: !!window.__pixexls?.store?.doc,
  toast: (document.getElementById('toast')?.textContent || '').trim()
}));
check('لينك تالف ما بيكسرش البرنامج', bad.hasDoc && bad.toast.length > 0, bad.toast.slice(0, 45));
check('مفيش أخطاء صفحة مع اللينك التالف', errs3.length === 0, errs3.slice(0, 2).join(' | '));

// 7. the size warning is honest about very long links
const longOne = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { buildShareLink } = await import(new URL('js/engines/share-link.js', location.href).href);
  const rnd = () => Array.from({ length: 60 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  const base = JSON.parse(JSON.stringify(store.doc.layers[0]));
  for (let i = 0; i < 220; i++) {
    store.doc.layers.push({ ...JSON.parse(JSON.stringify(base)), id: 'x' + i, name: rnd() });
  }
  const r = await buildShareLink(store.doc);
  return { tooLong: r.tooLong, length: r.length };
});
check('اللينك الطويل بيتحذّر منه بصراحة', longOne.tooLong === true, `${longOne.length} حرف`);

check('مفيش أخطاء صفحة خالص', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/850-share.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
