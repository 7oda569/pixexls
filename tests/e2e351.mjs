// Every filter the engine has must be on the phone's filter row. The row used to be a hand-written
// list, so the newest effects existed only inside «كل الفلاتر» — the place the phone never opens.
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

const tab = await page.evaluate(() => {
  const b = [...document.querySelectorAll('.mep-tab')].find((x) => (x.textContent || '').trim() === 'فلاتر');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
check('the filters tab is on the phone panel', !!tab);
await page.mouse.click(tab.x, tab.y);
await new Promise(r => setTimeout(r, 900));

const row = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/filter-engine.js', document.baseURI).href);
  const chips = [...document.querySelectorAll('#mep-body [data-flt]')].map((b) => ({ k: b.dataset.flt, label: (b.textContent || '').trim() }));
  return { engineKeys: m.FILTER_KEYS, chips };
});
check('the row has one chip per engine filter', row.chips.length === row.engineKeys.length,
  `${row.chips.length} chips vs ${row.engineKeys.length} keys`);
check('every engine filter is on the row', row.engineKeys.every((k) => row.chips.some((c) => c.k === k)),
  JSON.stringify(row.engineKeys.filter((k) => !row.chips.some((c) => c.k === k))));
check('the two new effects are on the row', ['chroma', 'disp'].every((k) => row.chips.some((c) => c.k === k)),
  JSON.stringify(row.chips.filter((c) => ['chroma', 'disp'].includes(c.k))));

// the row and the full panel must agree, key by key
const parity = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/filter-engine.js', document.baseURI).href);
  const b = document.getElementById('mep-open-filters');
  b.click();
  await new Promise((r) => setTimeout(r, 900));
  const sliders = [...document.querySelectorAll('#sheet-body input[type=range], .sheet-body input[type=range]')]
    .map((x) => x.id).filter((id) => id && id.startsWith('fl-'));
  return { sliders, keys: m.FILTER_KEYS };
});
check('the full panel has a slider for every filter', parity.keys.every((k) => parity.sliders.includes('fl-' + k.toLowerCase())),
  JSON.stringify(parity.sliders));

// close the full sheet the parity check opened, so the phone panel is the thing on screen again
await page.evaluate(() => document.querySelector('#sheet-close')?.click());
await new Promise(r => setTimeout(r, 700));

// The panel body is short: the row wraps, so the newest chips sit below the fold. Scroll the panel
// like a person does, then press the chip with a real mouse click.
const scrolled = await page.evaluate(() => {
  const body = document.getElementById('mep-body');
  const before = body.scrollTop;
  body.scrollTop = body.scrollHeight;
  const chip = [...document.querySelectorAll('#mep-body [data-flt]')].find((x) => x.dataset.flt === 'disp');
  const r = chip.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { before, after: body.scrollTop, x: r.left + r.width / 2, y: r.top + r.height / 2, onTop: hit === chip || chip.contains(hit), hit: hit ? (hit.id || hit.className || hit.tagName) : null };
});
check('scrolling the panel brings the new chips into view', scrolled.after > scrolled.before, JSON.stringify(scrolled));
check('the displacement chip is under the finger after the scroll', scrolled.onTop === true, JSON.stringify(scrolled));
await page.mouse.click(scrolled.x, scrolled.y);
await new Promise(r => setTimeout(r, 800));
const applied = await page.evaluate(() => {
  const f = window.__pixexls.store.active?.filters || {};
  return { disp: f.disp || 0, chroma: f.chroma || 0 };
});
check('the displacement chip writes the value onto the layer', applied.disp > 0, JSON.stringify(applied));

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
