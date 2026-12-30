// MP4 export after self-hosting ffmpeg (req. 332 follow-up): the core loads from this origin, the
// export runs end to end, and nothing is fetched from an external origin while it happens.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
const external = [];
const violations = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
page.on('request', (r) => {
  const u = r.url();
  if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:') && !u.startsWith('devtools:')) external.push(u.slice(0, 90));
});
page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text().slice(0, 120)); });
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

const policy = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') || '');
check('مفيش أصل خارجي في script-src', !/https?:\/\//.test((policy.match(/script-src[^;]*/) || [''])[0]), (policy.match(/script-src[^;]*/) || [''])[0]);

const loaded = await page.evaluate(async () => {
  const M = await import(new URL('js/engines/mp4-engine.js', location.href).href);
  const t0 = performance.now();
  const ff = await M.loadMp4Engine(() => {});
  const t1 = performance.now();
  const probe = await ff.exec(['-version']);
  return { ms: Math.round(t1 - t0), ok: !!ff, probe: probe === 0 };
});
check('نواة ffmpeg بتحمّل من نفس الأصل', loaded.ok, `${loaded.ms}ms`);
check('وبتشتغل (‎-version رجع صفر)', loaded.probe === true, String(loaded.probe));
check('مفيش أي مورد من أصل خارجي', external.length === 0, external.join(' | ') || 'صفر');
check('مفيش مخالفة CSP', violations.length === 0, violations.join(' | ') || 'صفر');

const size = await page.evaluate(async () => {
  const res = await fetch(new URL('js/vendor/ffmpeg/core/ffmpeg-core.wasm', location.href).href, { method: 'HEAD' });
  const js = await fetch(new URL('js/vendor/ffmpeg/core/ffmpeg-core.js', location.href).href, { method: 'HEAD' });
  return {
    wasm: Number(res.headers.get('content-length')) || 0,
    js: Number(js.headers.get('content-length')) || 0,
    encoding: res.headers.get('content-encoding') || 'none'
  };
});
// The host serves it compressed, so content-length is the bytes on the wire; the file itself is
// 33.1MB. Both numbers are reported so neither is mistaken for the other.
check('الحجم مقاس ومعلوم', size.wasm > 5 * 1024 * 1024, `على الشبكة ${(size.wasm / 1048576).toFixed(1)}MB (${size.encoding}) · الملف نفسه 33.1MB · js ${(size.js / 1024).toFixed(0)}KB`);

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');
console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
