// Two things a phone could not do before: see every filter chip without scrolling, and set a layer's
// position and size by number instead of dragging handles on a 30% zoom canvas.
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

const tab = async (name) => {
  const box = await page.evaluate((name) => {
    const b = [...document.querySelectorAll('.mep-tab')].find((x) => (x.textContent || '').trim() === name);
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, name);
  if (box) { await page.mouse.click(box.x, box.y); await new Promise(r => setTimeout(r, 900)); }
  return !!box;
};

// ---- 1) every filter chip is under the finger without scrolling
check('the filters tab opens', await tab('فلاتر'));
const chips = await page.evaluate(() => {
  const body = document.getElementById('mep-body');
  const br = body.getBoundingClientRect();
  const list = [...document.querySelectorAll('#mep-body [data-flt]')];
  const out = list.map((c) => {
    const r = c.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return { k: c.dataset.flt, inPanel: r.top >= br.top - 1 && r.bottom <= br.bottom + 1, onScreen: r.top >= 0 && r.bottom <= window.innerHeight, onTop: hit === c || c.contains(hit), cx, cy };
  });
  return { out, scrollTop: body.scrollTop, bodyH: Math.round(br.height), contentH: body.scrollHeight };
});
check('the panel did not need a scroll', chips.scrollTop === 0, JSON.stringify({ scrollTop: chips.scrollTop, bodyH: chips.bodyH, contentH: chips.contentH }));
check('every filter chip is inside the panel without scrolling', chips.out.every((c) => c.inPanel), JSON.stringify(chips.out.filter((c) => !c.inPanel).map((c) => c.k)));
check('every filter chip is on screen without scrolling', chips.out.every((c) => c.onScreen), JSON.stringify(chips.out.filter((c) => !c.onScreen).map((c) => c.k)));
check('every filter chip is the thing under the finger', chips.out.every((c) => c.onTop), JSON.stringify(chips.out.filter((c) => !c.onTop).map((c) => c.k)));
check('the panel takes at most 45% of the screen', chips.bodyH <= Math.round(844 * 0.45) + 40, String(chips.bodyH));

// press the newest chip with a real click
const disp = chips.out.find((c) => c.k === 'disp');
await page.mouse.click(disp.cx, disp.cy);
await new Promise(r => setTimeout(r, 700));
const applied = await page.evaluate(() => (window.__pixexls.store.active?.filters || {}).disp || 0);
check('the displacement chip works from the row', applied > 0, String(applied));

// ---- 2) position and size by number
check('the adjust tab opens', await tab('تعديل'));
const fields = await page.evaluate(() => {
  const out = {};
  for (const k of ['x', 'y', 'w', 'h']) {
    const el = document.querySelector(`[data-box="${k}"]`);
    if (!el) return { missing: k };
    const r = el.getBoundingClientRect();
    out[k] = { value: Number(el.value), onScreen: r.top >= 0 && r.bottom <= window.innerHeight, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return out;
});
check('the panel has position and size fields', !fields.missing, JSON.stringify(fields));
check('they are on screen without scrolling', ['x', 'y', 'w', 'h'].every((k) => fields[k] && fields[k].onScreen), JSON.stringify(fields));

// type a width through the UI
await page.mouse.click(fields.w.x, fields.w.y);
await page.evaluate(() => { const el = document.querySelector('[data-box="w"]'); el.value = ''; });
await page.type('[data-box="w"]', '420', { delay: 20 });
await page.keyboard.press('Enter');
await new Promise(r => setTimeout(r, 800));
const sized = await page.evaluate(() => Math.round(window.__pixexls.store.active.w));
check('typing a width resizes the layer', sized === 420, String(sized));

// and the field follows a change made elsewhere (a drag)
await page.evaluate(() => { const s = window.__pixexls.store; s.updateLayer(s.active.id, { w: 260 }, { label: 'test', coalesce: false }); });
await new Promise(r => setTimeout(r, 700));
const followed = await page.evaluate(() => Number((document.querySelector('[data-box="w"]') || {}).value));
check('the field shows a size set somewhere else', followed === 260, String(followed));

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
