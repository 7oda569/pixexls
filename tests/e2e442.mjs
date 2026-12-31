// The user's own image Worker as the default provider: no key anywhere, a counter the person can see,
// and a real image generated from the published site. The failure cases are driven through a fake
// fetch so nothing here depends on the Worker being unhappy on purpose.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });

const out = await p.evaluate(async () => {
  const m = await import('./js/engines/proxy-image.js');
  m.resetQuota();
  const before = m.quota();
  const mk = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

  const fake = (status, body) => m.generateViaProxy('a red cube', { fetchImpl: async () => mk(status, body) });
  const r429 = await fake(429, { error: 'rate_limited' });
  const r403 = await fake(403, { error: 'origin_not_allowed' });
  const rNsfw = await fake(502, { error: 'inference_failed', detail: '8007: Input prompt contains NSFW content.' });
  const rBad = await fake(500, { error: 'boom' });
  // A success through the fake fetch must move the counter, exactly like a real one.
  const rOkFake = await m.generateViaProxy('a red cube', { fetchImpl: async () => mk(200, { ok: true, ms: 900, model: 'flux-1-schnell', result: { image: 'AAAA' } }) });
  const afterFake = m.quota();
  // The day's allowance is spent: it must refuse locally instead of calling the Worker at all.
  localStorage.setItem('pixexls.proxy.images.v1', JSON.stringify({ day: before.day, used: before.limit }));
  let called = 0;
  const rQuota = await m.generateViaProxy('a red cube', { fetchImpl: async () => { called += 1; return mk(200, {}); } });
  m.resetQuota();

  return {
    base: location.origin,
    before,
    r429: { reason: r429.reason, message: r429.message },
    r403: { reason: r403.reason, message: r403.message },
    rNsfw: { reason: rNsfw.reason, message: rNsfw.message },
    rBad: { reason: rBad.reason, message: rBad.message },
    rOkFake: { ok: rOkFake.ok, provider: rOkFake.provider, bytes: rOkFake.bytes },
    afterFake,
    rQuota: { reason: rQuota.reason, message: rQuota.message, called }
  };
});

check('the counter starts at the documented daily allowance', out.before.limit === 35 && out.before.left === 35, `limit ${out.before.limit} · left ${out.before.left}`);
check('429 says the rate limit in words, not a status code', out.r429.reason === 'rateLimited' && /٣٠ طلب|30 requests/.test(out.r429.message), out.r429.message);
check('403 says the request came from a disallowed origin', out.r403.reason === 'originNotAllowed' && /أصل غير مسموح/.test(out.r403.message), out.r403.message);
check('a refused prompt says the provider refused it, not "unknown error"', out.rNsfw.reason === 'refused' && /اترفض/.test(out.rNsfw.message), out.rNsfw.message);
check('a server error carries the status and the detail', out.rBad.reason === 'proxyError' && /500/.test(out.rBad.message), out.rBad.message);
check('a successful image counts against the day', out.rOkFake.ok && out.rOkFake.provider === 'proxy' && out.afterFake.used === 1 && out.afterFake.left === 34, `used ${out.afterFake.used} · left ${out.afterFake.left}`);
check('when the day is spent it refuses locally without calling the Worker', out.rQuota.reason === 'quota' && out.rQuota.called === 0, `${out.rQuota.message} · calls ${out.rQuota.called}`);

// The real thing: one image from this published page, through the Worker, no key involved.
const real = await p.evaluate(async () => {
  const m = await import('./js/engines/proxy-image.js');
  const t0 = Date.now();
  const r = await m.generateViaProxy('a single red cube on a white table, soft studio light, minimal');
  return {
    ok: r.ok,
    reason: r.reason,
    message: r.message,
    ms: r.ms,
    wall: Date.now() - t0,
    bytes: r.bytes,
    dims: `${r.width}×${r.height}`,
    head: String(r.dataUrl || '').slice(0, 30),
    len: String(r.dataUrl || '').length,
    left: m.quota().left,
    model: r.model
  };
});
check('a real image comes back from the published site', real.ok === true, `${real.reason || ''} ${real.message || ''}`.trim());
check('it is a real JPEG of real size, not a placeholder', real.head.startsWith('data:image/jpeg;base64,') && real.bytes > 50000 && real.dims === '1024×1024', `${real.bytes} bytes · ${real.dims} · ${real.model}`);
check('the Worker reports its own time, and the wall clock is close to it', real.ms > 0 && real.wall < real.ms + 6000, `worker ${real.ms}ms · round trip ${real.wall}ms`);
check('the real image counted against the counter', real.left <= 34, `left ${real.left}`);

// The panel must show the counter to the person, not only in the engine.
await p.evaluate(() => window.__pixexls?.shell?.ui?.openSheet?.('ai'));
await new Promise((r) => setTimeout(r, 1200));
const panel = await p.evaluate(() => {
  const el = document.querySelector('#ai-quota');
  return { exists: !!el, text: el ? el.textContent.trim() : '' };
});
check('the AI panel shows how many free images are left', panel.exists && /\d+/.test(panel.text), panel.text);
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
