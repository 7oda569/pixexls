// Where the first 2.2 seconds go: a CPU profile of the cold load on the weak-phone profile, plus the
// resource waterfall. Function-level self time comes from the V8 profiler through CDP.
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
await client.send('Profiler.enable');
await client.send('Profiler.setSamplingInterval', { interval: 1000 });
await client.send('Profiler.start');
const t0 = Date.now();
await page.goto(BASE + '/', { waitUntil: 'load', timeout: 90000 });
const loadWall = Date.now() - t0;
await new Promise((r) => setTimeout(r, 1500));
const { profile } = await client.send('Profiler.stop');
const wall = Date.now() - t0;

// Self time per node, then roll up by function+file.
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const self = new Map();
const counts = new Map();
for (let i = 0; i < profile.samples.length; i++) {
  const id = profile.samples[i];
  const dt = profile.timeDeltas[i] || 0;
  self.set(id, (self.get(id) || 0) + dt);
  counts.set(id, (counts.get(id) || 0) + 1);
}
const roll = new Map();
for (const [id, us] of self) {
  const n = byId.get(id);
  if (!n) continue;
  const cf = n.callFrame || {};
  const file = (cf.url || '').split('/').pop() || '(native)';
  const key = `${cf.functionName || '(anonymous)'} @ ${file}:${cf.lineNumber ?? 0}`;
  roll.set(key, (roll.get(key) || 0) + us);
}
const top = [...roll.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, us]) => [k, Math.round(us / 1000)]);
const total = [...self.values()].reduce((s, v) => s + v, 0);
const res = await page.evaluate(() => {
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const r = performance.getEntriesByType('resource').map((x) => ({ n: x.name.split('/').pop(), s: Math.round(x.startTime), d: Math.round(x.duration), kb: Math.round((x.transferSize || 0) / 1024) }));
  const js = r.filter((x) => /\.js$/.test(x.n)).sort((a, b) => a.s - b.s);
  return {
    nav: { fcp: Math.round((performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || 0), dcl: Math.round(nav.domContentLoadedEventEnd || 0), load: Math.round(nav.loadEventEnd || 0) },
    firstJs: js.slice(0, 6), lastJsEnd: js.length ? Math.max(...js.map((x) => x.s + x.d)) : 0,
    jsCount: js.length, fonts: r.filter((x) => /woff2/.test(x.n)).map((x) => [x.n, x.s, x.d])
  };
});
console.log(JSON.stringify({ loadWall, wall, profiledMs: Math.round(total / 1000), top, ...res }, null, 1));
await browser.close();
