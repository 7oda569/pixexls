// req. 115 — the task queue: jobs run one at a time, in order, with progress, and a failed job does not
// stop the ones behind it. Measured by enqueueing real jobs and watching what actually ran.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1100, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(async () => {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    if (window.caches) { const k = await caches.keys(); await Promise.all(k.map((x) => caches.delete(x))); }
  } catch { /* nothing cached */ }
});
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const out = await p.evaluate(async () => {
  const q = await import(new URL('js/engines/task-queue.js', location.href).href);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const order = [];
  const progressSeen = [];
  let overlap = false;
  let active = 0;
  const seen = [];
  q.onTaskChange((snap) => { seen.push(snap); });
  const job = (name, ms, failAt = -1) => q.enqueue({
    kind: 'test',
    label: name,
    total: 3,
    run: async (signal, report) => {
      active += 1;
      if (active > 1) overlap = true;
      order.push(`start:${name}`);
      for (let i = 1; i <= 3; i += 1) {
        await sleep(ms);
        report(i, 3);
        progressSeen.push(`${name}:${i}`);
        if (i === failAt) { active -= 1; throw new Error('boom'); }
      }
      active -= 1;
      order.push(`end:${name}`);
      return { ok: true };
    }
  });
  const a = job('A', 60);
  const bId = job('B', 40, 2); // fails on purpose, halfway
  const c = job('C', 30);
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const snap = q.snapshot();
    if (!snap.running && !snap.queued.length) break;
    await sleep(80);
  }
  await sleep(300);
  return {
    ids: [a, bId, c].filter(Boolean).length,
    order,
    overlap,
    progressSeen,
    pill: !!document.getElementById('task-pill'),
    finalSnap: q.snapshot()
  };
});

check('three jobs were queued', out.ids === 3, `${out.ids} ids`);
check('they did not run on top of each other', out.overlap === false);
check('A ran first and finished before the next started', out.order[0] === 'start:A' && out.order[1] === 'end:A', out.order.join(' → '));
check('progress was reported for each step', out.progressSeen.length >= 7, `${out.progressSeen.length} progress ticks`);
check('a failed job did not stop the queue', out.order.includes('end:C'), out.order.join(' → '));
check('the queue ends empty', !out.finalSnap.running && out.finalSnap.queued.length === 0, JSON.stringify(out.finalSnap));
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
