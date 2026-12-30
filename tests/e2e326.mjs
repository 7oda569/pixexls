// A fresh load at desktop size must lay the editor out: the workspace takes the room, the status bar
// stays a thin strip, and the canvas is a real size with a sane zoom. A regression here collapsed the
// workspace to 38px and gave the status bar 756px, with the canvas at 54x54 and 5% zoom.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));

// Load straight at desktop size — not resized up from a phone, which is the case that used to work.
await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch {}
  try { localStorage.removeItem('pixexls.zoom'); } catch {}
});
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await page.evaluate(() => document.getElementById('first-run')?.remove());
await new Promise((r) => setTimeout(r, 700));

const box = await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), y: Math.round(b.top) }; };
  return {
    app: r('#app'),
    menubar: r('.menubar'),
    toolstrip: r('.toolstrip'),
    workspace: r('.workspace'),
    statusbar: r('.statusbar'),
    view: r('#view'),
    zoom: String(Math.round((window.__pixexls.store.view.zoom || 0) * 100)) + '%'
  };
});
check('مساحة العمل واخدة أغلب الشاشة', box.workspace && box.workspace.h > 600, `${box.workspace ? box.workspace.h : 0}px`);
check('شريط الحالة رفيع مش واخد الشاشة', box.statusbar && box.statusbar.h <= 40, `${box.statusbar ? box.statusbar.h : 0}px`);
check('الكانفس مقاسه منطقي مش 54px', box.view && box.view.w > 300 && box.view.h > 300, box.view ? `${box.view.w}×${box.view.h}` : 'none');
const zoomNum = Number(String(box.zoom).replace(/[^\d.]/g, ''));
check('والزوم معقول مش 5%', zoomNum >= 15, box.zoom || '—');
// The phone layout must not inherit the desktop rows: load straight at 390 and check the same things.
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await page.evaluate(() => document.getElementById('first-run')?.remove());
await new Promise((r) => setTimeout(r, 600));
const phone = await page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; };
  const bodyOverflow = getComputedStyle(document.body).overflow;
  window.scrollTo(0, 50);
  const scrolled = window.scrollY;
  window.scrollTo(0, 0);
  return { workspace: r('.workspace'), view: r('#view'), bodyOverflow, scrolled };
});
check('390: مساحة العمل والكانفس لسه منطقيين', phone.workspace && phone.workspace.h > 300 && phone.view && phone.view.w > 150, `${phone.workspace?.h}px · ${phone.view?.w}×${phone.view?.h}`);
check('390: الصفحة مش بتتزحزح (الشِل مقفول على الشاشة)', phone.bodyOverflow === 'hidden' && phone.scrolled === 0, `overflow=${phone.bodyOverflow} scrollY=${phone.scrolled}`);
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));

await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
