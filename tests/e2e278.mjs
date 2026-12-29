// Themes (req. 160): four palettes, applied live, remembered, and each one measured for contrast.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await page.setViewport({ width: 390, height: 844, isMobile: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => { localStorage.removeItem('pixexls.theme.v1'); });
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(700);

const opened = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('theme');
  await new Promise((r) => setTimeout(r, 500));
  const body = document.querySelector('.sheet-body');
  return {
    themes: body.querySelectorAll('[data-theme]').length,
    active: document.documentElement.dataset.theme || '',
    rows: body.querySelectorAll('.list-plain li').length,
    text: body.textContent
  };
});
check('لوحة الثيمات فيها ٤ ثيمات', opened.themes === 4, String(opened.themes));
check('الثيم الافتراضي مطبّق', opened.active === 'dark', opened.active);
check('وفيها قياس تباين لكل ثيم', opened.rows === 4 && /4\.5|٤٫٥/.test(opened.text), String(opened.rows));

const changed = await page.evaluate(async () => {
  const before = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelector('[data-theme="light"]').click();
  await new Promise((r) => setTimeout(r, 300));
  const after = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  const bodyBg = getComputedStyle(document.body).backgroundColor;
  return { before, after, bodyBg, stored: localStorage.getItem('pixexls.theme.v1'), attr: document.documentElement.dataset.theme };
});
check('الثيم بيتغيّر فعلًا على الصفحة', changed.before !== changed.after && changed.attr === 'light', JSON.stringify(changed).slice(0, 120));
check('والاختيار بيتحفظ', changed.stored === 'light', String(changed.stored));

await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(700);
const persisted = await page.evaluate(() => ({
  attr: document.documentElement.dataset.theme || '',
  bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
}));
check('وبيرجع بعد إعادة التحميل', persisted.attr === 'light' && persisted.bg === '#f4f1ec', JSON.stringify(persisted));

// The number that matters is the weakest word on the real screen, in every theme — not a table of
// five colours picked by hand.
const audit = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('theme');
  await new Promise((r) => setTimeout(r, 1200));
  const { auditLiveSurface, setTheme } = await import(new URL('js/engines/theme.js', location.href).href);
  const rows = auditLiveSurface({ root: document });
  setTheme('dark');
  return {
    all: rows.every((r) => r.below.length === 0 && r.min >= 4.5),
    worst: Math.min(...rows.map((r) => r.min)),
    rows: rows.map((r) => `${r.id}:${r.min}/${r.below.length}`)
  };
});
check('كل الثيمات بتعدّي ٤٫٥:١ على الشاشة', audit.all === true, `${audit.rows.join(' ')}`);
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('theme');
});
await wait(500);
await page.screenshot({ path: '/tmp/e2e278-theme.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
