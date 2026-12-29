// The command palette reaches the newer work: history, text fit, rulers, safe zones, guides, saving
// a colour, and every saved text style / effect preset by name.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile216-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);

const setup = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  try { localStorage.removeItem('pixexls.textStyles.v1'); localStorage.removeItem('pixexls.effectPresets.v1'); } catch {}
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const text = store.addLayer('text', { name: 'عنوان', text: 'عنوان' });
  store.updateLayer(text.id, { size: 40, font: 'Cairo', w: 400, h: 120 }, { label: 'setup', coalesce: false });
  const ts = await import(new URL('js/engines/text-styles.js', document.baseURI).href);
  ts.saveStyle('عنوان رئيسي', { font: 'Amiri', size: 120, color: '#e8b464', align: 'right' });
  const labels = window.__pixexls.shell.paletteCommands().map((c) => c.label);
  return { textId: text.id, labels };
});
check('القايمة فيها «خطوات العمل»', setup.labels.some((l) => /خطوات العمل/.test(l)), setup.labels.length + ' أمر');
check('وفيها «املأ الصندوق بالنص»', setup.labels.some((l) => /املأ الصندوق/.test(l)));
check('وفيها المساطر ومناطق الأمان والأدلة', setup.labels.some((l) => /المساطر/.test(l)) && setup.labels.some((l) => /مناطق أمان/.test(l)) && setup.labels.some((l) => /الأدلة/.test(l)));
check('وكل ستايل نص محفوظ بقى أمر', setup.labels.some((l) => /ستايل نص: عنوان رئيسي/.test(l)), setup.labels.filter((l) => /ستايل/.test(l)).join(' | '));
check('وكل ستايل تأثير (منهم الجاهزين) بقى أمر', setup.labels.filter((l) => /ستايل تأثير/.test(l)).length >= 3,
  setup.labels.filter((l) => /ستايل تأثير/.test(l)).join(' | '));

// run a style command from the palette itself
const openPalette = async () => {
  await page.evaluate(() => window.__pixexls.shell.openPalette());
  await wait(400);
};
const typeAndRun = async (text) => {
  await page.evaluate((t) => {
    const input = document.querySelector('.cp-input');
    input.value = t;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, text);
  await wait(350);
  const first = await page.evaluate(() => {
    const row = document.querySelector('.cp-item');
    return row ? row.textContent.trim() : '';
  });
  await page.keyboard.press('Enter');
  await wait(600);
  return first;
};

await openPalette();
const firstRow = await typeAndRun('عنوان رئيسي');
const applied = await page.evaluate((id) => {
  const l = window.__pixexls.store.doc.layers.find((x) => x.id === id);
  return { font: l.font, size: l.size, color: l.color };
}, setup.textId);
check('اختيار ستايل النص من القايمة طبّقه فعلًا', applied.font === 'Amiri' && applied.size === 120 && applied.color === '#e8b464',
  `${firstRow.slice(0, 40)} → ${JSON.stringify(applied)}`);

// history command opens the panel
await openPalette();
await typeAndRun('خطوات العمل');
const hist = await page.evaluate(() => ({
  open: !!document.querySelector('#hist-list'),
  title: document.querySelector('#sheet-title')?.textContent || ''
}));
check('أمر «خطوات العمل» بيفتح اللوحة', hist.open === true, hist.title);

// fit text command reports the result
await page.evaluate((id) => {
  const { store } = window.__pixexls;
  store.updateLayer(id, { size: 200 }, { label: 'grow', coalesce: false });
  window.__pixexls.ui.closeSheet?.();
}, setup.textId);
await wait(400);
await openPalette();
await typeAndRun('املأ الصندوق');
const fitted = await page.evaluate((id) => ({
  size: Math.round(window.__pixexls.store.doc.layers.find((x) => x.id === id).size),
  toast: document.querySelector('#toast')?.textContent || ''
}), setup.textId);
check('أمر «املأ الصندوق» ظبط المقاس', fitted.size < 200, `${fitted.size}px · ${fitted.toast.slice(0, 30)}`);

// rulers toggle from the palette
const rulersBefore = await page.evaluate(() => window.__pixexls.store.rulers);
await openPalette();
await typeAndRun(rulersBefore ? 'إخفاء المساطر' : 'إظهار المساطر');
const rulersAfter = await page.evaluate(() => window.__pixexls.store.rulers);
check('أمر المساطر بيقلب الحالة', rulersAfter === !rulersBefore, `${rulersBefore} → ${rulersAfter}`);

await page.evaluate(() => window.__pixexls.store.setRulers(true));
await page.screenshot({ path: '/downloads/palette-216.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
