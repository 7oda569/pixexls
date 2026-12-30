// Launch-loop fixes: every menu in the bar must actually receive the click (a fixed document-tab strip
// used to sit on top of all ten), and the eyedropper must apply the colour without a console error.
// The check uses elementFromPoint and a real mouse click — a programmatic .click() hid this bug for weeks.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));

for (const [w, h] of [[1280, 900], [390, 844]]) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: w === 390 ? 2 : 1 });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.evaluate(async () => {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch {}
  });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
  await page.evaluate(() => document.getElementById('first-run')?.remove());

  const bar = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.menu-btn')];
    const covered = [];
    for (const b of btns) {
      const r = b.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!t || !(b.contains(t) || t === b)) covered.push((b.textContent || '').trim().slice(0, 12));
    }
    return { total: btns.length, covered };
  });
  if (bar.total > 0) {
    check(`كل قوائم الشريط بتستقبل الكليك (${w}px)`, bar.covered.length === 0, bar.covered.join(' · '));
  } else {
    console.log(`SKIP  مفيش شريط قوائم على ${w}px (التخطيط بيخبّيه)`);
  }
  if (w === 1280) {
    // A real mouse click, not .click(): the bug was a layer on top, and a scripted click ignored it.
    const pos = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.menu-btn')].find((x) => (x.textContent || '').includes('ملف'));
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    });
    if (pos) {
      await page.mouse.click(pos.x, pos.y);
      await new Promise((r) => setTimeout(r, 400));
      const open = await page.evaluate(() => !!document.querySelector('.menu-pop'));
      check('كليك بالماوس على «ملف» بيفتح القائمة فعلًا', open === true);
      await page.evaluate(() => document.body.click());
    } else {
      check('كليك بالماوس على «ملف» بيفتح القائمة فعلًا', false, 'الزر مش موجود');
    }
  }
  // The canvas still starts below the bars: the fix must not push the design off screen.
  const stage = await page.evaluate(() => Math.round(document.querySelector('.stage')?.getBoundingClientRect().top || 0));
  check(`مساحة التصميم لسه ظاهرة تحت الشريط (${w}px)`, stage > 40 && stage < h * 0.5, `${stage}px`);
}

// Eyedropper: the colour has to land, with no console error.
await page.setViewport({ width: 1280, height: 900 });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
const drop = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 120; c.height = 120;
  const x = c.getContext('2d'); x.fillStyle = '#00a0ff'; x.fillRect(0, 0, 120, 120);
  s.addImageLayer(c.toDataURL(), 120, 120, 'قطارة');
  const before = s.toolSettings.brush.color;
  s.bus.emit('color:picked', { hex: '#00a0ff', empty: false });
  await new Promise((r) => setTimeout(r, 250));
  return { before, after: s.toolSettings.brush.color };
});
check('القطارة بتحط اللون فعلًا', drop.after === '#00a0ff' && drop.before !== drop.after, `${drop.before} → ${drop.after}`);
check('مفيش خطأ في الكونسول (pushRecent)', !errs.some((e) => /pushRecent/.test(e)), errs.join(' | ').slice(0, 120));

await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
