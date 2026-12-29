// Background task queue (req. 116): one long job at a time, progress in one place, a failing job
// does not block the rest, and a job cut off by a reload is reported as interrupted.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: '/tmp/pxmp4profile' });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 860 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(700);

// Order, progress, and a failure that must not eat the job behind it.
const order = await page.evaluate(async () => {
  const q = await import(new URL('js/engines/task-queue.js', document.baseURI).href);
  const log = [];
  const mk = (name, steps, fail = false) => q.runQueued({
    kind: 'test', label: name, total: steps,
    run: async (signal, progress) => {
      log.push(`start:${name}`);
      for (let i = 1; i <= steps; i++) { await new Promise((r) => setTimeout(r, 40)); progress(i, steps); }
      if (fail) throw new Error('boom');
      log.push(`end:${name}`);
      return name;
    }
  });
  const pillDuring = [];
  const p1 = mk('A', 3);
  const p2 = mk('B', 2, true);
  const p3 = mk('C', 2);
  await new Promise((r) => setTimeout(r, 90));
  pillDuring.push(document.querySelector('#task-pill')?.textContent || '', document.querySelector('#task-pill')?.hidden);
  const out = await Promise.all([p1, p2, p3]);
  await new Promise((r) => setTimeout(r, 150));
  return { log, out, pillDuring, pillAfter: document.querySelector('#task-pill')?.hidden };
});
check('المهام بتتنفذ واحدة ورا التانية', order.log.join(',') === 'start:A,end:A,start:B,start:C,end:C', order.log.join(' · '));
check('مهمة فشلت مقلبتش اللي بعدها', order.out[0] === 'A' && order.out[1].ok === false && order.out[2] === 'C', JSON.stringify(order.out.map((o) => (typeof o === 'string' ? o : o.reason))));
check('البيّان (pill) بيظهر أثناء الشغل ويختفي بعده', order.pillDuring[1] === false && order.pillAfter === true, `${order.pillDuring.join(' / ')}`);

// The MP4 export is a queue job now: it must still produce a real file.
const exp = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(320, 240);
  store.updateLayer(store.addLayer('shape', { name: 'bg', shape: 'rect' }).id, { x: 0, y: 0, w: 320, h: 240, fill: '#20304a' }, { label: 'bg', coalesce: false });
  store.doc.frames = []; store.addFrame(); store.addFrame();
  store.frames().forEach((f) => { f.duration = 800; });
  const q = await import(new URL('js/engines/task-queue.js', document.baseURI).href);
  const eng = await import(new URL('js/engines/mp4-engine.js', document.baseURI).href);
  const r = await q.runQueued({ kind: 'export', label: 'MP4', run: () => eng.exportFramesMp4(store, { scale: 1 }) });
  return { ok: r.ok, bytes: r.bytes, frames: r.frames };
});
check('التصدير عبر الطابور طلع ملف حقيقي', exp.ok && exp.bytes > 1000, `${exp.bytes} بايت · ${exp.frames} إطار`);

// A job that never finishes + a reload: the record must come back as interrupted, not as done.
await page.evaluate(async () => {
  const q = await import(new URL('js/engines/task-queue.js', document.baseURI).href);
  q.enqueue({ kind: 'ai', label: 'وظيفة طويلة', total: 10, run: () => new Promise(() => {}) });
  await new Promise((r) => setTimeout(r, 300));
});
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(1200);
const interrupted = await page.evaluate(async () => {
  const q = await import(new URL('js/engines/task-queue.js', document.baseURI).href);
  const jobs = await q.interruptedJobs();
  return { count: jobs.length, kinds: jobs.map((j) => j.kind), statuses: jobs.map((j) => j.status) };
});
check('وظيفة اتقطعت بالريلود بترجع «متوقفة» مش «خلصت»', interrupted.count > 0 && interrupted.statuses.every((s) => s === 'interrupted'), JSON.stringify(interrupted));

await page.screenshot({ path: '/tmp/e2e233-queue.png' });
if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
