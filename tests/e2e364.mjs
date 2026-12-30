// Item 18 — removing an element by measurement: mask the region's pixels, fill them from their
// neighbours, and prove with pixels that the element is gone and the fill matches what surrounds it.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2500));

const out = await page.evaluate(async () => {
  const regions = await import(new URL('js/engines/regions-engine.js', document.baseURI).href);
  const remove = await import(new URL('js/engines/remove-engine.js', document.baseURI).href);
  const c = document.createElement('canvas');
  c.width = 400; c.height = 300;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 400, 300);
  ctx.fillStyle = '#e11d48'; ctx.fillRect(60, 60, 120, 80);
  ctx.fillStyle = '#2563eb'; ctx.fillRect(260, 160, 100, 90);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const found = regions.detectElements(img, { tolerance: 40, minArea: 300 });
  const red = found.elements.find((e) => /e11d48/i.test(e.color));
  const res = remove.removeRegion(img, { x: red.x, y: red.y, w: red.w, h: red.h, color: red.color }, { tolerance: 90, grow: 2, passes: 80 });

  // how many pixels of the removed colour are left inside the box?
  const countRed = (data) => {
    let n = 0;
    for (let y = red.y; y < red.y + red.h; y++) {
      for (let x = red.x; x < red.x + red.w; x++) {
        const i = (y * 400 + x) * 4;
        if (Math.abs(data[i] - 225) < 40 && Math.abs(data[i + 1] - 29) < 40 && Math.abs(data[i + 2] - 72) < 40) n++;
      }
    }
    return n;
  };
  // and how many pixels of the blue block were disturbed?
  const countBlueBefore = (data) => {
    let n = 0;
    for (let y = 160; y < 250; y++) for (let x = 260; x < 360; x++) {
      const i = (y * 400 + x) * 4;
      if (Math.abs(data[i] - 37) < 40 && Math.abs(data[i + 1] - 99) < 40 && Math.abs(data[i + 2] - 235) < 40) n++;
    }
    return n;
  };
  return {
    region: { x: red.x, y: red.y, w: red.w, h: red.h, color: red.color },
    before: { red: countRed(img.data), blue: countBlueBefore(img.data) },
    after: { red: countRed(res.data), blue: countBlueBefore(res.data) },
    stats: { removed: res.removed, remaining: res.remaining, passes: res.passes, fillVsRing: res.fillVsRing, tookMs: res.tookMs },
    // the fill colour at the centre of the old box
    centre: (() => { const i = ((red.y + red.h / 2) * 400 + (red.x + red.w / 2)) * 4; return [res.data[i], res.data[i + 1], res.data[i + 2]]; })()
  };
});
console.log(JSON.stringify(out));

check('the red block was found to remove', out.region.w === 120 && out.region.h === 80, JSON.stringify(out.region));
check('there was red to remove before', out.before.red > 8000, String(out.before.red));
check('no red is left after the removal', out.after.red === 0, `before ${out.before.red} → after ${out.after.red}`);
check('the hole is filled with the surrounding white', out.centre.every((v) => v > 240), JSON.stringify(out.centre));
check('the fill matches the ring around it', out.stats.fillVsRing !== null && out.stats.fillVsRing < 12, String(out.stats.fillVsRing));
check('everything that was masked got filled', out.stats.remaining === 0, JSON.stringify(out.stats));
check('the other block is untouched', out.after.blue === out.before.blue, `${out.before.blue} → ${out.after.blue}`);
check('removal is fast enough for a phone', out.stats.tookMs < 1500, String(out.stats.tookMs));

check('no page errors', errs.length === 0, errs.join(' | '));
const passed = results.filter(r => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
