// The video engine is 35 MB. It must be fetched once, then load from the browser's cache: the second
// export cannot ask the user to download it again on a phone plan.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));

const loadEngine = () => page.evaluate(async () => {
  const m = await import(new URL('js/engines/mp4-engine.js', document.baseURI).href);
  const states = [];
  const t0 = performance.now();
  await m.loadMp4Engine((state, info) => states.push(state + (info && info.pct != null ? ':' + Math.round(info.pct * 100) : '')));
  const ms = Math.round(performance.now() - t0);
  let cached = null;
  try {
    const names = await caches.keys();
    const open = names.includes('pixexls-ffmpeg-core-v1') ? await caches.open('pixexls-ffmpeg-core-v1') : null;
    if (open) {
      const keys = await open.keys();
      cached = keys.map((k) => k.url.split('/').pop());
    }
  } catch { cached = 'unavailable'; }
  return { ms, states: states.slice(0, 6), cached };
});

const cold = await loadEngine();
check('the engine loads the first time', cold.ms > 0 && cold.states.length > 0, JSON.stringify(cold).slice(0, 200));
check('the first load stores the core in the browser cache', Array.isArray(cold.cached) && cold.cached.some((f) => /wasm/.test(f)), JSON.stringify(cold.cached));

await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const warm = await loadEngine();
check('the second load reads it from the cache, not the network', warm.states.includes('cached') || warm.ms < cold.ms / 2,
  `cold ${cold.ms}ms → warm ${warm.ms}ms · ${JSON.stringify(warm.states.slice(0, 4))}`);
check('the warm load is much faster', warm.ms < cold.ms / 2, `${cold.ms}ms → ${warm.ms}ms`);

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
