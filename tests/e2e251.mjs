// Docked panel state (req. 146): the chosen side panel must survive a reload, and the lit tab must
// match the content that came back — the review caught «الطبقات» lit over «القنوات» content.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(500);

const clicked = await page.evaluate(async () => {
  document.querySelector('#side-tabs [data-stab="channels"]')?.click();
  await new Promise((r) => setTimeout(r, 300));
  return { stored: JSON.parse(localStorage.getItem('pixexls.layout') || '{}').side, active: [...document.querySelectorAll('#side-tabs [data-stab].active')].map((b) => b.dataset.stab) };
});
check('اختيار اللوحة بيتحفظ فورًا', clicked.stored === 'channels', JSON.stringify(clicked));

await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(800);
const after = await page.evaluate(() => ({
  active: [...document.querySelectorAll('#side-tabs [data-stab].active')].map((b) => b.dataset.stab),
  docked: window.__pixexls.shell.docked.side,
  content: (document.querySelector('#side-body, .side-body')?.textContent || '').trim().slice(0, 60)
}));
check('بعد الريلود التبويب المضيء هو المحتوى', after.active.length === 1 && after.active[0] === after.docked, JSON.stringify(after));
check('المحتوى رجع على نفس اللوحة', after.docked === 'channels', after.docked);

await page.evaluate(() => document.querySelector('#side-tabs [data-stab="layers"]')?.click());
await wait(300);
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(800);
const back = await page.evaluate(() => ({ active: [...document.querySelectorAll('#side-tabs [data-stab].active')].map((b) => b.dataset.stab), docked: window.__pixexls.shell.docked.side }));
check('والرجوع للطبقات بيتحفظ كمان', back.docked === 'layers' && back.active[0] === 'layers', JSON.stringify(back));

const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
