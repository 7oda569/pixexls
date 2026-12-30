// Resource registry (req. 205): the panel lists what the open document depends on, puts the missing
// items first with a reason, and jumps to the layer that uses one. A design with a font nobody has
// must show that font as missing — not just list the fonts that happen to exist.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.store, { timeout: 30000 });

// A design that needs four different things: a real font, a font nobody has, an embedded image and a
// smart source that is gone.
const setup = await page.evaluate(async () => {
  document.getElementById('first-run')?.remove();
  const s = window.__pixexls.store;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const cv = document.createElement('canvas'); cv.width = 60; cv.height = 60;
  const c = cv.getContext('2d'); c.fillStyle = '#4fd1c5'; c.fillRect(0, 0, 60, 60);
  const img = s.addImageLayer(cv.toDataURL('image/png'), 60, 60, 'صورة مضمّنة');
  const real = s.addLayer('text', { text: 'خط موجود', font: 'Cairo', x: 40, y: 40 });
  const ghost = s.addLayer('text', { text: 'خط مش موجود', font: 'NoSuchFontXYZ', x: 40, y: 200 });
  const smart = s.addImageLayer(cv.toDataURL('image/png'), 40, 40, 'سماورت');
  s.updateLayer(smart.id, { smartId: 'gone-entry' }, { label: 'smart', coalesce: false });
  return { layers: s.doc.layers.length, ghost: ghost.id, real: real.id, img: img.id };
});
check('تصميم الاختبار اتعمل', setup.layers === 4, JSON.stringify(setup));

// Open it from the Help menu, the way a user would.
const opened = await page.evaluate(async () => {
  const help = [...document.querySelectorAll('button')].find((b) => /^مساعدة$/.test((b.textContent || '').trim()));
  help.click();
  await new Promise((r) => setTimeout(r, 400));
  const item = [...document.querySelectorAll('button, [role="menuitem"]')].find((b) => /سجل الأصول/.test(b.textContent || ''));
  if (!item) return 'no-item';
  item.click();
  await new Promise((r) => setTimeout(r, 700));
  return document.getElementById('sheet')?.hidden === false ? 'open' : 'closed';
});
check('اللوحة بتفتح من قائمة مساعدة', opened === 'open', opened);

await page.waitForFunction(() => /أصل|الأصول/.test(document.querySelector('#rr-state')?.textContent || ''), { timeout: 15000 }).catch(() => {});
const state = await page.evaluate(() => document.querySelector('#rr-state')?.textContent || '');
check('الفحص بيقول فيه ناقص وبكام', /ناقص/.test(state) && /\d/.test(state), state.slice(0, 120));

const rows = await page.evaluate(() => [...document.querySelectorAll('[data-rr-row]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
const ghostRow = rows.find((r) => /NoSuchFontXYZ/.test(r)) || '';
const realRow = rows.find((r) => /Cairo/.test(r)) || '';
check('الخط اللي مش موجود ظاهر بـ«ناقص»', /ناقص/.test(ghostRow), ghostRow.slice(0, 80));
check('والخط الموجود ظاهر بـ«موجود»', /موجود/.test(realRow) && !/ناقص/.test(realRow), realRow.slice(0, 80));
check('والمصدر الذكي الضايع ظاهر ناقص', rows.some((r) => /gone-entry/.test(r) && /ناقص/.test(r)));
check('والصورة المضمّنة ظاهر إنها موجودة', rows.some((r) => /صورة مضمّنة/.test(r) && /موجود/.test(r)));

// "Missing only" really filters, and the missing rows come first by default.
await page.evaluate(() => { const c = document.querySelector('#rr-only-missing'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
await wait(300);
const filtered = await page.evaluate(() => [...document.querySelectorAll('[data-rr-row]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
check('فلتر «الناقص بس» بيشيل الموجود', filtered.length > 0 && filtered.every((r) => /ناقص/.test(r)), `${filtered.length} صف`);

// Jumping to the layer actually selects it.
const jumped = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('[data-rr-go]')].find((b) => b.dataset.rrGo);
  if (!btn) return null;
  const id = btn.dataset.rrGo;
  btn.click();
  return { id, active: window.__pixexls.store.doc.activeLayerId };
});
check('زرار «روح للطبقة» بيحدد الطبقة فعلًا', !!jumped && jumped.active === jumped.id, JSON.stringify(jumped));

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));
await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
