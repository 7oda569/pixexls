// The elements panel on a phone-sized photo takes ~1s and it is synchronous. The panel must say it is
// measuring BEFORE the work starts (so a frozen panel never looks like a dead button), and the result
// must still arrive. Measured through the panel's own text changes, on a 4.2 megapixel image.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2500));

await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 2048;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 2048, 2048);
  g.addColorStop(0, '#1e293b'); g.addColorStop(1, '#7c3aed');
  x.fillStyle = g; x.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 40; i++) { x.fillStyle = `hsl(${i * 9} 70% 55%)`; x.fillRect((i * 97) % 1800, (i * 211) % 1800, 180, 140); }
  s.doc.width = 2048; s.doc.height = 2048;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.addImageLayer(c.toDataURL('image/jpeg', 0.9), 2048, 2048, '4MP photo');
  await new Promise(r => setTimeout(r, 1200));
});

await page.evaluate(() => window.__pixexls.ui.openSheet('elements'));
await new Promise(r => setTimeout(r, 1500));

// Press the real button and record every text the status line takes, with timestamps.
const trace = await page.evaluate(async () => {
  const el = document.querySelector('#el-status');
  const seen = [];
  const t0 = performance.now();
  const mo = new MutationObserver(() => seen.push({ t: Math.round(performance.now() - t0), text: el.textContent.trim().slice(0, 40) }));
  mo.observe(el, { childList: true, characterData: true, subtree: true });
  const btn = document.querySelector('#el-run');
  const r = btn.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const reachable = !!hit && (hit === btn || btn.contains(hit));
  btn.click();
  await new Promise((res) => setTimeout(res, 2500));
  mo.disconnect();
  return { reachable, seen, final: el.textContent.trim() };
});
check('the measure button answers elementFromPoint without scrolling', trace.reachable);
const measuring = trace.seen.find((s) => /بأقيس|measuring/.test(s.text));
check('the panel says it is measuring before the work starts', !!measuring, measuring ? `${measuring.t}ms: ${measuring.text}` : JSON.stringify(trace.seen.slice(0, 3)));
const result = trace.seen.find((s) => /اتلقى|Found/.test(s.text)) || (/اتلقى|Found/.test(trace.final) ? { t: -1 } : null);
check('the result still arrives after the measuring line', !!result, trace.final.slice(0, 60));
check('the measuring line came before the result', !!measuring && !!result && (result.t === -1 || measuring.t <= result.t), `${measuring?.t} <= ${result?.t}`);
check('no page errors', errs.length === 0, errs.join(' | '));
const pass = results.filter(r => r.p).length;
console.log(`\n${pass}/${results.length}`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
