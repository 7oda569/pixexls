// The phone home screen must not promise what is not there, and its quick tools must do something.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2400));
const dismiss = await page.evaluate(() => {
  const b = [...document.querySelectorAll('#first-run button')].find((x) => /متشوفهاش|don't show|never/i.test(x.textContent));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
if (dismiss) { await page.mouse.click(dismiss.x, dismiss.y); await new Promise(r => setTimeout(r, 600)); }

// The app opens on the editor; the home screen is where the quick tools live.
await page.evaluate(() => window.__pixexls.mobile.go('home'));
await new Promise(r => setTimeout(r, 700));
const home = await page.evaluate(() => {
  const badge = document.querySelector('.pro-badge');
  const tools = [...document.querySelectorAll('[data-mqt]')].map((b) => ({
    label: b.querySelector('.mqt-lbl') ? b.querySelector('.mqt-lbl').textContent.trim() : '',
    disabled: b.disabled,
    soon: !!b.querySelector('.mqt-soon')
  }));
  return { pro: !!badge, tools };
});
check('no "Pro" badge promises a tier that does not exist', home.pro === false, String(home.pro));
check('no quick tool is greyed out as "coming soon"', home.tools.every((t) => !t.soon && !t.disabled), JSON.stringify(home.tools.filter((t) => t.soon || t.disabled)));
check('the quick tools list still has real entries', home.tools.length >= 6, String(home.tools.length));

// Press «محرر فيديو» and land on the timeline tab.
const video = await page.evaluate(() => {
  const b = [...document.querySelectorAll('[data-mqt]')].find((x) => /فيديو|Video/i.test(x.textContent));
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, onTop: !!el && (el === b || b.contains(el)) };
});
check('the video tool is reachable', !!video && video.onTop, JSON.stringify(video));
if (video) { await page.mouse.click(video.x, video.y); await new Promise(r => setTimeout(r, 900)); }
const landed = await page.evaluate(() => ({
  screen: document.getElementById('app').dataset.screen,
  hasMp4: !!document.getElementById('mtl-mp4'),
  activeTab: (document.querySelector('[data-mtab].active') || {}).dataset ? document.querySelector('[data-mtab].active').dataset.mtab : null
}));
check('pressing it opens the editor on the timeline', landed.screen === 'editor' && landed.hasMp4 === true, JSON.stringify(landed));

// And the 3D tool opens a real panel.
await page.evaluate(() => window.__pixexls.mobile.go('home'));
await new Promise(r => setTimeout(r, 600));
const three = await page.evaluate(() => {
  const b = [...document.querySelectorAll('[data-mqt]')].find((x) => /3D/.test(x.textContent));
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, onTop: !!el && (el === b || b.contains(el)) };
});
check('the 3D tool is reachable', !!three && three.onTop, JSON.stringify(three));
if (three) { await page.mouse.click(three.x, three.y); await new Promise(r => setTimeout(r, 1200)); }
const sheet = await page.evaluate(() => {
  const s = document.getElementById('sheet');
  const title = document.getElementById('sheet-title');
  return { open: s ? getComputedStyle(s).display !== 'none' : false, title: title ? title.textContent.trim() : '' };
});
check('pressing it opens a real 3D panel', sheet.open === true && sheet.title.length > 0, JSON.stringify(sheet));
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
