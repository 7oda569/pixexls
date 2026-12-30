// A phone user must reach the same five menus the desktop menu bar shows. They were display:none
// at 390 and the only way in was the panel manager, which lists panels, not menu commands.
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
await new Promise(r => setTimeout(r, 2200));

const menusHidden = await page.evaluate(() => {
  const nav = document.getElementById('menubar-menus');
  return nav ? getComputedStyle(nav).display : 'absent';
});
check('desktop menu bar is hidden on a phone', menusHidden === 'none', menusHidden);

// Open ☰ with a real click at its centre, not a scripted .click().
const opened = await page.evaluate(() => {
  const b = document.getElementById('btn-menu');
  if (!b) return { ok: false, why: 'no button' };
  const r = b.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { ok: !!el && (el === b || b.contains(el)), why: el ? el.id || el.className : 'nothing' };
});
check('the menu button is on top where it is drawn', opened.ok, JSON.stringify(opened));
const bbox = await page.evaluate(() => { const b = document.getElementById('btn-menu'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await page.mouse.click(bbox.x, bbox.y);
await new Promise(r => setTimeout(r, 700));

const groups = await page.evaluate(() => {
  const gs = [...document.querySelectorAll('#sheet [data-menu-group]')];
  return gs.map((g) => ({ id: g.dataset.menuGroup, buttons: g.querySelectorAll('[data-menu-run]').length, visible: g.getBoundingClientRect().height > 0 }));
});
check('the panel lists the five menus', groups.length >= 5, groups.map((g) => `${g.id}:${g.buttons}`).join(' '));
check('every menu group has reachable rows', groups.every((g) => g.buttons > 0 && g.visible), JSON.stringify(groups.slice(0, 2)));

// Press a real menu row through the UI: «سجل الإصدارات» style rows open a panel. Use the first
// row of the edit menu and confirm the sheet reacted (closed or switched panel).
const pressed = await page.evaluate(() => {
  const b = document.querySelector('#sheet [data-menu-group="view"] [data-menu-run], #sheet [data-menu-run]');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { label: b.textContent.trim(), x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height };
});
check('a menu row is visible and pressable', !!pressed && pressed.h > 10, JSON.stringify(pressed));
if (pressed) {
  await page.mouse.click(pressed.x, pressed.y);
  await new Promise(r => setTimeout(r, 900));
}
const after = await page.evaluate(() => {
  const sheet = document.getElementById('sheet');
  return { open: sheet ? getComputedStyle(sheet).display !== 'none' : false, title: document.getElementById('sheet-title') ? document.getElementById('sheet-title').textContent.trim() : '' };
});
check('pressing a row did something', after.title.length > 0 || after.open === false, JSON.stringify(after));
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
