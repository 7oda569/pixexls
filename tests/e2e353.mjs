// A toast that covers the controls is a toast that hides the thing the user is reaching for. And the
// add-frame button must say what it does.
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

// undo with nothing to undo: a real button press that always fires a toast
const undo = await page.evaluate(() => {
  const b = document.getElementById('mea-crop') || document.getElementById('btn-undo');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
check('the crop button is on the phone bar', !!undo, JSON.stringify(undo));
await page.mouse.click(undo.x, undo.y);
await new Promise(r => setTimeout(r, 350));
const toastText = await page.evaluate(() => { const el = document.getElementById('toast'); return el ? { hidden: el.hidden, text: el.textContent.trim().slice(0, 30), bottom: el.style.bottom } : null; });
console.log('toast state:', JSON.stringify(toastText));
const toast = await page.evaluate(() => {
  const el = document.getElementById('toast');
  if (!el || el.hidden) return { shown: false };
  const r = el.getBoundingClientRect();
  const under = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const panel = document.getElementById('mobile-editor-panel');
  const pr = panel ? panel.getBoundingClientRect() : null;
  return {
    shown: true,
    rect: { top: Math.round(r.top), bottom: Math.round(r.bottom) },
    panelTop: pr ? Math.round(pr.top) : null,
    abovePanel: pr ? r.bottom <= pr.top + 2 : null,
    under: under.slice(0, 3).map((x) => x.id || x.className || x.tagName)
  };
});
check('a toast is on screen after the action', toast.shown === true, JSON.stringify(toast));
check('the toast sits above the phone panel, not on it', toast.abovePanel === true, JSON.stringify(toast));

// the colour row under the toast must still be reachable by hit test
const colour = await page.evaluate(() => {
  const sw = document.querySelector('#mep-body input[type=color], .mep-actions, #mep-body .madjust');
  if (!sw) return { found: false };
  const r = sw.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const toastEl = document.getElementById('toast');
  return { found: true, under: hit ? (hit.id || hit.className || hit.tagName) : null, coveredByToast: !!(toastEl && !toastEl.hidden && toastEl.contains(hit)) };
});
check('the controls under the toast are not covered by it', colour.found && colour.coveredByToast === false, JSON.stringify(colour));

// the add-frame button says «إطار جديد»
await page.evaluate(() => { const b = [...document.querySelectorAll('.mep-tab')].find((x) => (x.textContent || '').trim() === 'خط زمني'); if (b) b.click(); });
await new Promise(r => setTimeout(r, 900));
const addBtn = await page.evaluate(() => {
  const b = document.getElementById('mtl-add');
  return b ? { text: (b.textContent || '').trim(), disabled: b.disabled } : null;
});
check('the add-frame button is there and enabled', !!addBtn && !addBtn.disabled, JSON.stringify(addBtn));
check('it says «إطار جديد»', !!addBtn && addBtn.text.includes('إطار جديد'), JSON.stringify(addBtn && addBtn.text));

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
