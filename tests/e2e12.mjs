// Phase 3b E2E: starter templates open real, editable documents.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile12-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));

await page.evaluate(() => window.__pixexls.ui.openSheet('templates'));
await new Promise((r) => setTimeout(r, 400));
const listed = await page.evaluate(() => document.querySelectorAll('[data-tpl]').length);
check('template gallery lists every template', listed === 4, `${listed} templates`);
await page.screenshot({ path: `${SHOTS}/100-templates.png` });

await page.evaluate(() => document.querySelector('[data-tpl="quote-post"]').click());
await new Promise((r) => setTimeout(r, 800));
const quote = await page.evaluate(() => {
  const doc = window.__pixexls.store.doc;
  return {
    w: doc.width, h: doc.height, bg: doc.background, bgColor: doc.backgroundColor,
    layers: doc.layers.length,
    types: doc.layers.map((l) => l.type),
    quote: doc.layers.find((l) => l.type === 'text')?.text,
    dir: doc.layers.find((l) => l.type === 'text')?.direction
  };
});
check('quote template builds a real document', quote.w === 1080 && quote.h === 1080 && quote.bg === 'color' && quote.bgColor === '#141210', JSON.stringify({ w: quote.w, h: quote.h, bg: quote.bgColor }));
check('template layers are real and editable', quote.layers >= 3 && quote.types.includes('text') && quote.types.includes('shape'), JSON.stringify(quote.types));
check('template carries Arabic RTL text', quote.dir === 'rtl' && /التصميم/.test(quote.quote || ''), quote.quote);

const painted = await page.evaluate(() => {
  const { view } = window.__pixexls;
  const d = view.vctx.getImageData(0, 0, view.view.width, view.view.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n += 1;
  return n;
});
check('template renders pixels', painted > 100000, `${painted} px`);
await page.screenshot({ path: `${SHOTS}/101-quote-template.png` });

// editing a template layer works like any other layer
const edited = await page.evaluate(() => {
  const store = window.__pixexls.store;
  const layer = store.doc.layers.find((l) => l.type === 'text');
  store.updateLayer(layer.id, { text: 'نص جديد من القالب' }, { label: 'tpl-edit', coalesce: false });
  return store.doc.layers.find((l) => l.id === layer.id).text;
});
check('template text can be edited', edited === 'نص جديد من القالب', edited);

// a second template switches the document size
await page.evaluate(() => window.__pixexls.ui.openSheet('templates'));
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => document.querySelector('[data-tpl="promo-story"]').click());
await new Promise((r) => setTimeout(r, 800));
const story = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height, layers: window.__pixexls.store.doc.layers.length }));
check('story template switches document size', story.w === 1080 && story.h === 1920 && story.layers >= 5, JSON.stringify(story));
await page.screenshot({ path: `${SHOTS}/102-story-template.png` });

// templates survive a save + reload
await page.evaluate(() => window.__pixexls.store.saveProject());
await new Promise((r) => setTimeout(r, 700));
await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1500));
const restored = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, layers: window.__pixexls.store.doc.layers.length }));
check('template document survives reload', restored.w === 1080 && restored.layers >= 5, JSON.stringify(restored));

check('no console/page errors in templates pass', errors.length === 0, errors.slice(0, 4).join(' | '));
fs.writeFileSync(`${SHOTS}/results12.json`, JSON.stringify({ results, errors }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
