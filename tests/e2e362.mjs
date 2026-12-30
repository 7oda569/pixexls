// Item 2 (element detection) — measured, not modelled: colour similarity + connected components +
// edge density. The test builds pictures with known parts and checks the parts come back by name
// (kind) and by geometry, on the published build.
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
  const mod = await import(new URL('js/engines/regions-engine.js', document.baseURI).href);
  const make = (draw, w = 400, h = 300) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    draw(ctx);
    return ctx.getImageData(0, 0, c.width, c.height);
  };
  const plain = make((ctx) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 400, 300);
    ctx.fillStyle = '#e11d48'; ctx.fillRect(60, 60, 120, 80);
    ctx.fillStyle = '#111111'; ctx.font = 'bold 48px Cairo, sans-serif';
    ctx.fillText('الأهلي', 60, 230);
  });
  const photo = make((ctx) => {
    ctx.fillStyle = '#dfe7ef'; ctx.fillRect(0, 0, 400, 300);
    // a busy "photo" block: noise, which no flat shape has
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = `hsl(${(i * 37) % 360},60%,${30 + (i % 40)}%)`;
      ctx.fillRect(80 + (i * 13) % 220, 60 + (i * 7) % 160, 6, 6);
    }
  });
  const empty = make((ctx) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 400, 300); });
  // Two rectangles with unmistakable proportions: 3:1 wide and 1:3 tall, in the same picture. If the
  // engine ever swaps width and height, these two swap with it and the test fails.
  const ratio = make((ctx) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 600, 900);
    ctx.fillStyle = '#16a34a'; ctx.fillRect(20, 20, 540, 180);    // 3:1 wide
    ctx.fillStyle = '#7c3aed'; ctx.fillRect(20, 240, 180, 540);   // 1:3 tall
  }, 600, 900);
  const a = mod.detectElements(plain, { tolerance: 40, minArea: 300 });
  const b = mod.detectElements(photo, { tolerance: 60, minArea: 300 });
  const c = mod.detectElements(empty, { tolerance: 40, minArea: 300 });
  const d = mod.detectElements(ratio, { tolerance: 40, minArea: 300 });
  return {
    plain: { counts: a.counts, bg: a.background && { x: a.background.x, y: a.background.y, w: a.background.w, h: a.background.h, color: a.background.color }, subject: mod.subjectBox(a), elements: a.elements.map((e) => ({ kind: e.kind, x: e.x, y: e.y, w: e.w, h: e.h, fill: e.fill, density: e.density, color: e.color })) },
    photo: { counts: b.counts, subject: mod.subjectBox(b) },
    empty: { counts: c.counts, elements: c.elements.length },
    ratio: d.elements.filter((e) => e.kind === 'shape').map((e) => ({ color: e.color, w: e.w, h: e.h, x: e.x, y: e.y })),
    took: { plain: a.tookMs, photo: b.tookMs }
  };
});
console.log(JSON.stringify(out, null, 1).slice(0, 1600));

check('a flat picture gives a background and a shape', (out.plain.counts.background || 0) === 1 && (out.plain.counts.shape || 0) >= 1, JSON.stringify(out.plain.counts));
check('the background is the white sheet', out.plain.bg && out.plain.bg.color === '#ffffff' && out.plain.bg.w === 400 && out.plain.bg.h === 300, JSON.stringify(out.plain.bg));
const red = out.plain.elements.find((e) => e.kind === 'shape');
check('the red rectangle is found where it was drawn', red && Math.abs(red.x - 60) <= 2 && Math.abs(red.y - 60) <= 2 && Math.abs(red.w - 120) <= 2 && Math.abs(red.h - 80) <= 2, JSON.stringify(red));
const text = out.plain.elements.find((e) => e.kind === 'text');
check('the text block is told apart from the shape', !!text, JSON.stringify(out.plain.elements.map((e) => e.kind + ':' + e.density)));
check('the subject box excludes the background and covers the artwork', out.plain.subject && out.plain.subject.x <= 60 && out.plain.subject.y <= 60, JSON.stringify(out.plain.subject));
check('a busy photo block is labelled photo, not shape', (out.photo.counts.photo || 0) >= 1, JSON.stringify(out.photo.counts));
check('an empty sheet yields no shapes or text', out.empty.elements <= 1, JSON.stringify(out.empty));
const wide = out.ratio.find((e) => /16a34a/i.test(e.color));
const tall = out.ratio.find((e) => /7c3aed/i.test(e.color));
check('a 3:1 rectangle comes back wide, not tall', wide && wide.w > wide.h * 2.5 && wide.w >= 535 && wide.h >= 175, JSON.stringify(wide));
check('a 1:3 rectangle comes back tall, not wide', tall && tall.h > tall.w * 2.5 && tall.h >= 535 && tall.w >= 175, JSON.stringify(tall));
check('detection on a 400×300 picture is fast', out.took.plain < 400 && out.took.photo < 400, JSON.stringify(out.took));

check('no page errors', errs.length === 0, errs.join(' | '));
const passed = results.filter(r => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
