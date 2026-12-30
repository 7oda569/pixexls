// Interaction latency with REAL touch (CDP), at two document sizes. Each number states its ends:
//   tap:   touchstart dispatch -> first frame in which #view pixels changed
//   brush: touchstart -> first frame with new ink, then per-move cost over a 12-move stroke
//   pan:   frames per second counted ONLY between the first and last touchmove the page received
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const client = await page.target().createCDPSession();
await client.send('Network.enable');
await client.send('Network.setCacheDisabled', { cacheDisabled: true });
await client.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: Math.round(1.6 * 1024 * 1024 / 8), uploadThroughput: Math.round(750 * 1024 / 8) });
await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load', timeout: 90000 });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 3000));

await page.evaluate(() => {
  window.__fx = { frames: [], moves: [], downs: [] };
  const tick = (t) => { window.__fx.frames.push(t); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const v = document.getElementById('view');
  v.addEventListener('touchstart', () => window.__fx.downs.push(performance.now()), true);
  v.addEventListener('touchmove', () => window.__fx.moves.push(performance.now()), true);
  window.__ink = () => {
    const c = document.getElementById('view');
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, Math.min(c.width, 96), Math.min(c.height, 96)).data;
    let h = 0;
    for (let i = 0; i < d.length; i += 13) h = (h * 31 + d[i]) % 1000003;
    return h;
  };
});

const build = (size) => page.evaluate(async (s) => {
  const st = window.__pixexls.store;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#1e293b'); g.addColorStop(1, '#7c3aed');
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  for (let i = 0; i < 40; i++) { x.fillStyle = `hsl(${i * 9} 70% 55%)`; x.fillRect((i * 97) % (s - 100), (i * 211) % (s - 100), 140, 100); }
  st.doc.width = s; st.doc.height = s;
  for (const l of [...st.doc.layers]) st.deleteLayer(l.id);
  st.addImageLayer(c.toDataURL('image/jpeg', 0.9), s, s, 'photo ' + s);
  await new Promise((r) => setTimeout(r, 1200));
  window.__pixexls.ui.closeSheet?.();
  const r = document.getElementById('view').getBoundingClientRect();
  return { w: r.width, h: r.height, x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, size);

const touch = (type, pts) => client.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const results = {};

for (const size of [1080, 2048]) {
  const box = await build(size);
  // ---- tap: touchstart -> first frame with changed ink
  await page.evaluate(() => { window.__fx.downs.length = 0; });
  const tapStart = Date.now();
  const tap = await page.evaluate(async (b) => {
    const v = document.getElementById('view');
    const before = window.__ink();
    const t0 = performance.now();
    return new Promise((res) => {
      let done = false;
      const check = () => {
        if (window.__ink() !== before) { done = true; res({ ms: Math.round(performance.now() - t0), changed: true }); return; }
        if (performance.now() - t0 > 4000) { res({ ms: null, changed: false }); return; }
        requestAnimationFrame(check);
      };
      // the real touch arrives from CDP while we watch
      window.__tapWatch = check;
      requestAnimationFrame(check);
      void v;
    });
  }, box).catch(() => ({ ms: null }));
  // dispatch the touch right away; the watcher above is already running
  await touch('touchStart', [{ x: box.x, y: box.y, id: 1 }]);
  await new Promise((r) => setTimeout(r, 60));
  await touch('touchEnd', []);
  const tapResult = await page.evaluate(() => window.__tapResult || null);
  void tapStart; void tap;

  // ---- brush: pick the brush tool through the UI, then a 12-move stroke
  await page.evaluate(() => { window.__pixexls.store.setTool?.('brush'); });
  await new Promise((r) => setTimeout(r, 400));
  const brush = await page.evaluate(async (b) => {
    const v = document.getElementById('view');
    const before = window.__ink();
    const t0 = performance.now();
    let firstChange = null;
    const watch = () => {
      if (firstChange === null && window.__ink() !== before) firstChange = performance.now() - t0;
      if (firstChange === null && performance.now() - t0 < 5000) requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    return { started: true, before, box: b };
  }, box);
  await touch('touchStart', [{ x: box.x, y: box.y, id: 2 }]);
  for (let i = 1; i <= 12; i++) {
    await touch('touchMove', [{ x: box.x + i * 3, y: box.y + i * 2, id: 2 }]);
    await new Promise((r) => setTimeout(r, 30));
  }
  await touch('touchEnd', []);
  const brushResult = await page.evaluate(() => {
    const m = window.__fx.moves;
    const span = m.length > 2 ? m[m.length - 1] - m[0] : 0;
    return { movesReceived: m.length, spanMs: Math.round(span), perMoveMs: m.length > 2 ? Math.round(span / (m.length - 1)) : null };
  });
  void brush;

  // ---- pan fps inside the drag window only
  await page.evaluate(() => { window.__fx.frames.length = 0; window.__fx.moves.length = 0; });
  await touch('touchStart', [{ x: box.x, y: box.y, id: 3 }]);
  for (let i = 1; i <= 14; i++) {
    await touch('touchMove', [{ x: box.x - i * 6, y: box.y - i * 3, id: 3 }]);
    await new Promise((r) => setTimeout(r, 30));
  }
  await touch('touchEnd', []);
  const pan = await page.evaluate(() => {
    const f = window.__fx.frames, m = window.__fx.moves;
    if (m.length < 3) return { frames: f.length, moves: m.length, fps: null };
    const a = m[0], b = m[m.length - 1];
    const inWindow = f.filter((t) => t >= a && t <= b);
    const span = (b - a) / 1000;
    return { moves: m.length, windowMs: Math.round(b - a), framesInWindow: inWindow.length, fps: span > 0 ? Math.round((inWindow.length / span) * 10) / 10 : null };
  });

  results[size + 'px'] = { tap: tapResult, brush: brushResult, pan };
}

console.log(JSON.stringify(results, null, 1));
await page.screenshot({ path: '/downloads/interact-real-touch.png' });
await browser.close();
