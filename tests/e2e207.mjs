// My swatches: save the colour you are using, see it in the panel, keep it after a reload, and
// pull the colours the design already uses. The stock palette stays where it was.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile207-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);

const openSwatches = async () => {
  await page.evaluate(() => {
    const { shell } = window.__pixexls;
    shell.docked.bottom = 'swatches';
    shell.renderBottom();
  });
  await wait(400);
};

await page.evaluate(() => { try { localStorage.removeItem('pixexls.palette.v1'); } catch {} });
await openSwatches();

const initial = await page.evaluate(() => ({
  addBtn: !!document.querySelector('#sw-add'),
  designBtn: !!document.querySelector('#sw-design'),
  mine: document.querySelectorAll('[data-mine]').length,
  stock: document.querySelectorAll('.swatch-grid .swatch:not([data-mine])').length,
  note: document.querySelector('#sw-note')?.textContent || ''
}));
check('اللوحة فيها زرار «عينتي» و«ألوان التصميم»', initial.addBtn && initial.designBtn, `${initial.stock} لون جاهز`);
check('وعيناتك فاضية في الأول', initial.mine === 0 && /0/.test(initial.note), initial.note);

// save the current brush colour
await page.evaluate(() => {
  window.__pixexls.store.toolSettings.brush.color = '#c81e5a';
  document.querySelector('#sw-add').click();
});
await wait(500);
const saved = await page.evaluate(() => ({
  mine: [...document.querySelectorAll('[data-mine]')].map((b) => b.dataset.c),
  stored: JSON.parse(localStorage.getItem('pixexls.palette.v1') || '[]'),
  note: document.querySelector('#sw-note')?.textContent || ''
}));
check('اللون اتحفظ وظهر في عيناتك', saved.mine.includes('#c81e5a') && saved.stored.includes('#c81e5a'), saved.mine.join(','));
check('والسطر بيقول العدد', /1/.test(saved.note), saved.note);

// the saved swatch actually sets the colour
await page.evaluate(() => document.querySelector('[data-mine][data-c="#c81e5a"]').click());
await wait(250);
const picked = await page.evaluate(() => ({
  brush: window.__pixexls.store.toolSettings.brush.color,
  fill: window.__pixexls.store.toolSettings.shape.fill
}));
check('الضغط على عينتك بيحط اللون', picked.brush === '#c81e5a' && picked.fill === '#c81e5a', `${picked.brush} · ${picked.fill}`);

// survives a reload
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);
await openSwatches();
const afterReload = await page.evaluate(() => [...document.querySelectorAll('[data-mine]')].map((b) => b.dataset.c));
check('العينة فضلت بعد إعادة التحميل', afterReload.includes('#c81e5a'), afterReload.join(','));

// design colours: the layers' own colours get saved
await page.evaluate(() => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.addLayer('shape', { shape: 'rect', name: 'أ', fill: '#2f6fed' });
  store.addLayer('shape', { shape: 'rect', name: 'ب', fill: '#2f6fed' });
  store.addLayer('text', { name: 'ج', color: '#111111' });
});
await wait(400);
await openSwatches();
await page.evaluate(() => document.querySelector('#sw-design').click());
await wait(600);
const design = await page.evaluate(() => ({
  mine: [...document.querySelectorAll('[data-mine]')].map((b) => b.dataset.c),
  note: document.querySelector('#sw-note')?.textContent || ''
}));
check('ألوان التصميم اتضافت لعيناتك', design.mine.includes('#2f6fed') && design.mine.includes('#111111'), design.mine.join(','));
check('والسطر بيقول كام لون اتضاف', /اتضاف/.test(design.note), design.note);

// right-click removes one
await page.evaluate(() => {
  const b = document.querySelector('[data-mine][data-c="#111111"]');
  b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
});
await wait(500);
const removed = await page.evaluate(() => [...document.querySelectorAll('[data-mine]')].map((b) => b.dataset.c));
check('كليك يمين بيشيل العينة', !removed.includes('#111111'), removed.join(','));

// clear mine
await page.evaluate(() => document.querySelector('#sw-clear')?.click());
await wait(500);
const cleared = await page.evaluate(() => ({
  mine: document.querySelectorAll('[data-mine]').length,
  stock: document.querySelectorAll('.swatch-grid .swatch:not([data-mine])').length
}));
check('«امسح عيناتي» بيمسح وعينات البرنامج بتفضل', cleared.mine === 0 && cleared.stock >= 20, `${cleared.mine} / ${cleared.stock}`);

// recent colours: picking a stock colour puts it at the top of «آخر الألوان» and it survives a reload
await page.evaluate(() => {
  try { localStorage.removeItem('pixexls.recentColors.v1'); } catch {}
});
await openSwatches();
const recentBefore = await page.evaluate(() => document.querySelectorAll('[data-recent]').length);
await page.evaluate(() => document.querySelector('.swatch-grid .swatch[data-c="#22d3ee"]:not([data-mine])').click());
await wait(400);
await openSwatches();
const recentAfter = await page.evaluate(() => ({
  list: [...document.querySelectorAll('[data-recent]')].map((b) => b.dataset.c),
  label: document.querySelector('#sw-recent')?.previousElementSibling?.textContent || ''
}));
check('اللون المستخدم بيدخل «آخر الألوان»', recentBefore === 0 && recentAfter.list[0] === '#22d3ee', recentAfter.list.join(','));
check('والسطر مكتوب فوقه', /آخر الألوان/.test(recentAfter.label), recentAfter.label.trim());

await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);
await openSwatches();
const recentKept = await page.evaluate(() => [...document.querySelectorAll('[data-recent]')].map((b) => b.dataset.c));
check('وآخر الألوان فضلت بعد إعادة التحميل', recentKept.includes('#22d3ee'), recentKept.join(','));

await page.screenshot({ path: '/downloads/palette-207.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
