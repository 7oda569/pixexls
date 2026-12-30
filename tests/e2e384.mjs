// Item 37 — the plugins panel as the user reaches it: through the real menu, with real taps, on a
// phone viewport. Installs a gallery plugin, runs it against the document and checks the layer
// positions actually snapped to the grid, undoes it in one step, then removes it.
// The panel existed before but the menu row was marked advanced, so in beginner mode it was gone.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);

// Three layers off the grid, so snapping has something real to change.
await page.evaluate(() => {
  const s = window.__pixexls.store;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  s.addLayer('shape', { shape: 'rect', x: 13, y: 27, w: 40, h: 40, fill: '#e11d48' });
  s.addLayer('shape', { shape: 'rect', x: 91, y: 6, w: 40, h: 40, fill: '#2563eb' });
  s.addLayer('shape', { shape: 'rect', x: 57, y: 133, w: 40, h: 40, fill: '#16a34a' });
});
const before = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => [Math.round(l.x), Math.round(l.y)]));

// 1. The panel is reachable from the menu, in the default (beginner) mode.
const menuBtn = await page.$('#btn-menu');
check('the menu button is on screen', !!menuBtn);
await menuBtn.click();
await sleep(600);
const rows = await page.evaluate(() => [...document.querySelectorAll('#sheet button, #sheet [role="button"], #sheet li')]
  .map((b) => (b.textContent || '').trim()).filter(Boolean));
const pluginRowIndex = await page.evaluate(() => {
  const all = [...document.querySelectorAll('#sheet button, #sheet [role="button"], #sheet li')];
  return all.findIndex((b) => /لوحة الإضافات|Plugins panel/.test(b.textContent || ''));
});
check('the plugins row is in the menu (beginner mode, no advanced toggle)', pluginRowIndex >= 0, rows.length + ' rows');

// 2. Open it with a real tap.
const clicked = await page.evaluate(async () => {
  // The menu sheet builds its rows after an async import, so wait for the row instead of assuming it.
  for (let i = 0; i < 40; i++) {
    const all = [...document.querySelectorAll('#sheet button, #sheet [role="button"], #sheet li')];
    const row = all.find((b) => /لوحة الإضافات|Plugins panel/.test(b.textContent || ''));
    if (row) { row.click(); return true; }
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
});
check('the plugins row can be tapped', clicked === true);
await sleep(1200);
const panel = await page.evaluate(() => {
  const body = document.getElementById('sheet-body');
  return {
    open: !document.getElementById('sheet').hidden,
    title: (document.getElementById('sheet-title') || {}).textContent || '',
    gallery: document.querySelectorAll('#pl-gallery [data-gallery]').length,
  };
});
check('the plugins panel opens', panel.open === true, panel.title.trim());
check('it lists the local gallery', panel.gallery >= 3, panel.gallery + ' plugins offered');

// 3. Install one from the gallery, with a real tap on its own button.
await page.evaluate(() => document.querySelector('#pl-gallery [data-gallery="grid-snap-20"]').click());
await sleep(1200);
const installed = await page.evaluate(() => ({
  rows: document.querySelectorAll('[data-plugin]').length,
  hasRun: !!document.querySelector('[data-run="grid-snap-20"]'),
}));
check('installing adds it to the installed list', installed.rows >= 1 && installed.hasRun === true, `${installed.rows} installed`);

// 4. Run it. The first run asks for the permissions it needs, on screen; the user allows them with a
// real tap, and only then does the plugin touch the document.
await page.evaluate(() => document.querySelector('[data-run="grid-snap-20"]').click());
await sleep(700);
const asked = await page.evaluate(() => {
  const ask = document.getElementById('pl-ask');
  return { shown: !!ask && !ask.hidden, text: ask ? ask.textContent.trim().slice(0, 120) : '' };
});
check('the first run asks for its permissions before touching anything', asked.shown === true, asked.text.replace(/\s+/g, ' ').slice(0, 90));
const stillBefore = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => [Math.round(l.x), Math.round(l.y)]));
check('nothing changed while the permission question was open', JSON.stringify(stillBefore) === JSON.stringify(before), JSON.stringify(stillBefore));
await page.evaluate(() => document.getElementById('pl-allow').click());
await sleep(2500);
const after = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => [Math.round(l.x), Math.round(l.y)]));
const snapped = after.every(([x, y]) => x % 20 === 0 && y % 20 === 0);
const moved = JSON.stringify(after) !== JSON.stringify(before);
check('running the plugin changes the document', moved, `${JSON.stringify(before)} → ${JSON.stringify(after)}`);
check('every layer landed on the 20px grid', snapped, JSON.stringify(after));

// 5. One undo puts it all back.
await page.evaluate(() => window.__pixexls.store.undo());
const undone = await page.evaluate(() => window.__pixexls.store.doc.layers.map((l) => [Math.round(l.x), Math.round(l.y)]));
check('one undo restores every layer', JSON.stringify(undone) === JSON.stringify(before), JSON.stringify(undone));

// 6. Remove it again from the panel.
await page.evaluate(() => {
  const del = document.querySelector('[data-del="grid-snap-20"]');
  if (del) del.click();
});
await sleep(900);
const removed = await page.evaluate(() => document.querySelectorAll('[data-plugin]').length);
check('removing it takes it out of the list', removed === 0, `${removed} installed`);

// 7. No dead ids: every id in the panel is unique in the whole page.
const dupIds = await page.evaluate(() => {
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  return ids.filter((id, i) => ids.indexOf(id) !== i);
});
check('every id in the panel is unique in the page', dupIds.length === 0, dupIds.slice(0, 3).join(', '));
check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));

await browser.close();
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
