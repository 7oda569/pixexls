// req. 347 — the network comes back and the work that was waiting goes through by itself. The test
// takes the browser offline for real (CDP), registers a retry, and then brings it back: the retry has
// to run without anybody pressing anything, and the pill has to stop saying offline.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 900, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));

// One retry, registered the way a failed save registers one.
const queued = await p.evaluate(async () => {
  // The app's own instance: a second import would be a second module with its own state, and the test
  // would be measuring a copy nobody uses.
  const net = window.__pixexls.net;
  window.__ran = 0;
  window.__net = net;
  net.retryOnReconnect('save-project', async () => { window.__ran += 1; });
  return { online: net.isOnline(), pending: net.pendingRetries(), label: net.netLabel(true) };
});
check('the app starts online', queued.online === true, queued.label);
check('a retry waits in the queue', queued.pending.includes('save-project'), queued.pending.join(','));

// Offline for real.
const cdp = await p.target().createCDPSession();
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
await p.evaluate(() => window.dispatchEvent(new Event('offline')));
await new Promise((r) => setTimeout(r, 800));
const offline = await p.evaluate(() => ({ online: window.__net.isOnline(), label: window.__net.netLabel(true), pill: (document.getElementById('net-pill') || {}).textContent || '' }));
check('going offline is noticed', offline.online === false, offline.label);
check('the offline state says work is saved on the device', /أوفلاين|بيتحفظ/.test(offline.label), offline.label);
check('the pill says it on the screen', /أوفلاين|بيتحفظ/.test(offline.pill), offline.pill || '(no pill text)');
const stillWaiting = await p.evaluate(() => ({ ran: window.__ran, pending: window.__net.pendingRetries() }));
check('nothing runs while the network is down', stillWaiting.ran === 0 && stillWaiting.pending.length === 1, `ran ${stillWaiting.ran} · ${stillWaiting.pending.join(',')}`);

// Back online: the browser event plus the probe has to bring the queue through on its own.
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await p.evaluate(() => window.dispatchEvent(new Event('online')));
let after = { ran: 0, pending: ['save-project'] };
for (let i = 0; i < 20; i += 1) {
  await new Promise((r) => setTimeout(r, 400));
  after = await p.evaluate(() => ({ ran: window.__ran, pending: window.__net.pendingRetries(), online: window.__net.isOnline() }));
  if (after.ran > 0 && after.pending.length === 0) break;
}
check('the waiting work runs by itself when the network returns', after.ran === 1, `ran ${after.ran}`);
check('the queue is empty afterwards', after.pending.length === 0, after.pending.join(','));
check('the app knows it is online again', after.online === true);
const pillGone = await p.evaluate(() => { const el = document.getElementById('net-pill'); return !el || el.hidden || !/أوفلاين/.test(el.textContent || ''); });
check('the offline pill goes away', pillGone === true);

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
