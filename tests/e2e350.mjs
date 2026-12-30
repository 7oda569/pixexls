// The text panel opens for one reason: to type. The box you type in must be on screen without a
// scroll, above the advanced blocks, and it must be the thing under the finger.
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
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));

// add a text layer through the tool, like a person
const tool = await page.evaluate(() => {
  const b = [...document.querySelectorAll('.tool')].find((x) => (x.textContent || '').trim() === 'نص');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
check('the text tool is on the toolbar', !!tool);
await page.mouse.click(tool.x, tool.y);
await new Promise(r => setTimeout(r, 500));
await page.mouse.click(195, 240);
await new Promise(r => setTimeout(r, 1400));

const geo = await page.evaluate(() => {
  const inp = document.getElementById('txt-value');
  if (!inp) return { exists: false };
  const r = inp.getBoundingClientRect();
  const mid = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 12));
  const sheet = inp.closest('.sheet-body, #sheet-body, .sheet');
  return {
    exists: true,
    top: Math.round(r.top), bottom: Math.round(r.bottom), vh: window.innerHeight,
    onScreen: r.top >= 0 && r.bottom <= window.innerHeight,
    under: mid ? (mid.id || mid.tagName) : null,
    isInput: mid === inp,
    scrollTop: sheet ? sheet.scrollTop : null
  };
});
check('the text box is in the panel', geo.exists === true, JSON.stringify(geo));
check('it is on screen without scrolling', geo.onScreen === true, JSON.stringify(geo));
check('the finger lands on the text box', geo.isInput === true, JSON.stringify(geo));

// and it still works: type Arabic, the layer takes it
await page.evaluate(() => { const i = document.getElementById('txt-value'); i.focus(); i.value = ''; });
await page.type('#txt-value', 'الأهلي × الزمالك', { delay: 8 });
await page.keyboard.press('Enter');
await new Promise(r => setTimeout(r, 900));
const text = await page.evaluate(() => (window.__pixexls.store.doc.layers.find((l) => l.type === 'text') || {}).text || '');
check('typing reaches the layer', text.includes('الأهلي'), JSON.stringify(text));

// the advanced blocks are still there, further down
const advanced = await page.evaluate(() => {
  const ids = ['ar-type', 'tp-block', 'txt-styles'];
  return ids.map((id) => {
    const el = document.getElementById(id);
    if (!el) return { id, present: false };
    const r = el.getBoundingClientRect();
    return { id, present: true, below: r.top > 0 };
  });
});
check('the advanced blocks are still in the panel', advanced.every((a) => a.present), JSON.stringify(advanced));
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
