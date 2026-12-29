// Usage mode (req. 153/154): beginner hides the advanced tools and the machinery menus, expert shows
// everything, and the choice survives a reload. Nothing is deleted in either mode.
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
await page.evaluate(() => { localStorage.removeItem('pixexls.usageMode.v1'); });
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(800);

const beginner = await page.evaluate(() => {
  const tools = [...document.querySelectorAll('[data-tool]')].map((b) => b.dataset.tool);
  return { tools, mode: localStorage.getItem('pixexls.usageMode.v1') };
});
check('الافتراضي وضع مبتدئ', beginner.tools.length > 0 && !beginner.tools.includes('pen') && !beginner.tools.includes('wand'), JSON.stringify(beginner.tools));
check('الأدوات الأساسية موجودة', ['move', 'brush', 'text', 'shape'].every((t) => beginner.tools.includes(t)), beginner.tools.join(','));

const menuBeginner = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('menu');
  await new Promise((r) => setTimeout(r, 500));
  const body = document.querySelector('.sheet-body');
  return {
    sheets: [...body.querySelectorAll('[data-open-sheet]')].map((b) => b.dataset.openSheet),
    modes: [...body.querySelectorAll('[data-mode]')].map((b) => b.dataset.mode),
    hint: body.querySelector('#mode-hint')?.textContent?.trim() || ''
  };
});
check('القائمة فيها تبديل الوضع', menuBeginner.modes.length === 2, menuBeginner.modes.join(','));
check('وفيها تفسير للوضع', menuBeginner.hint.length > 20, menuBeginner.hint.slice(0, 60));
check('والمحرّك (إضافات/صلاحيات/موافقات) مخفي في وضع المبتدئ', !menuBeginner.sheets.includes('plugins') && !menuBeginner.sheets.includes('aiPermissions') && !menuBeginner.sheets.includes('approvals'), menuBeginner.sheets.join(','));

const expert = await page.evaluate(async () => {
  document.querySelector('[data-mode="expert"]').click();
  await new Promise((r) => setTimeout(r, 700));
  const tools = [...document.querySelectorAll('[data-tool]')].map((b) => b.dataset.tool);
  const body = document.querySelector('.sheet-body');
  return {
    tools,
    sheets: [...body.querySelectorAll('[data-open-sheet]')].map((b) => b.dataset.openSheet),
    stored: localStorage.getItem('pixexls.usageMode.v1'),
    on: document.querySelector('[data-mode="expert"]')?.classList.contains('on')
  };
});
check('التحويل لمحترف بيظهر كل الأدوات', expert.tools.includes('pen') && expert.tools.includes('wand') && expert.stored === 'expert', JSON.stringify(expert.tools));
check('وبيرجّع القوائم المتقدمة', expert.sheets.includes('plugins') && expert.sheets.includes('aiPermissions') && expert.sheets.includes('approvals'), expert.sheets.join(','));
check('والزرار النشط بيتحدد', expert.on === true);

await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);
const persisted = await page.evaluate(() => ({
  tools: [...document.querySelectorAll('[data-tool]')].map((b) => b.dataset.tool),
  stored: localStorage.getItem('pixexls.usageMode.v1')
}));
check('الوضع بيفضل بعد إعادة التحميل', persisted.stored === 'expert' && persisted.tools.includes('pen'), JSON.stringify(persisted).slice(0, 120));

const back = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('menu');
  await new Promise((r) => setTimeout(r, 600));
  document.querySelector('[data-mode="beginner"]').click();
  await new Promise((r) => setTimeout(r, 600));
  return { tools: [...document.querySelectorAll('[data-tool]')].map((b) => b.dataset.tool), stored: localStorage.getItem('pixexls.usageMode.v1') };
});
check('والرجوع لمبتدئ شغال', back.stored === 'beginner' && !back.tools.includes('pen'), JSON.stringify(back).slice(0, 120));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(() => localStorage.setItem('pixexls.usageMode.v1', 'beginner'));
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);
await page.evaluate(async () => { await window.__pixexls.shell.ui.openSheet('menu'); });
await wait(600);
await page.screenshot({ path: '/tmp/e2e277-mode.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
