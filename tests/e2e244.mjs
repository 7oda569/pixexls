// Saved panel layout (req. 146): the panel you left open comes back, and there is one way to reset.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: '/tmp/px244' });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 880 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await page.evaluate(() => localStorage.removeItem('pixexls.layout'));
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);

const start = await page.evaluate(() => window.__pixexls.shell.docked);
check('البداية على الترتيب الافتراضي', start.bottom === 'properties', JSON.stringify(start));

// Choose the timeline with a real click, then reload: it must come back.
const picked = await page.evaluate(async () => {
  document.querySelector('[data-btab="timeline"]').click();
  await new Promise((r) => setTimeout(r, 400));
  return { docked: window.__pixexls.shell.docked.bottom, saved: localStorage.getItem('pixexls.layout') };
});
check('اختيار اللوحة بيتحفظ بمفتاح pixexls.', picked.docked === 'timeline' && !!picked.saved && picked.saved.includes('timeline'), picked.saved || 'مفيش مفتاح');

await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(1000);
const restored = await page.evaluate(() => ({
  docked: window.__pixexls.shell.docked.bottom,
  activeTab: document.querySelector('[data-btab="timeline"]')?.classList.contains('active'),
  timelineRendered: !!document.querySelector('#tl-mp4')
}));
check('بعد الريلود اللوحة اللي اختارها هي اللي فتحت', restored.docked === 'timeline' && restored.activeTab === true, JSON.stringify(restored));

// One way back to the default.
const reset = await page.evaluate(async () => {
  const cmd = window.__pixexls.shell.paletteCommands().find((c) => /ترتيب اللوحات/.test(c.label || ''));
  if (!cmd) return { found: false };
  cmd.run();
  await new Promise((r) => setTimeout(r, 500));
  return { found: true, docked: window.__pixexls.shell.docked.bottom, saved: localStorage.getItem('pixexls.layout') };
});
check('فيه أمر واحد يرجّع الترتيب الافتراضي', reset.found && reset.docked === 'properties' && reset.saved === null, JSON.stringify(reset));

if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
