// The provider gateway: retry only what is worth retrying, never retry a refusal, and say why in
// words the person can act on. Every case is driven through a fake fetch, so nothing here spends a
// real request or a real key.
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
  const r = await import('./js/engines/ai-router.js');
  const msgs = [{ role: 'user', content: 'اكتب سطر واحد' }];
  const okBody = { choices: [{ message: { content: 'تمام' } }] };
  const mk = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const run = async (script, extra = {}) => {
    // Each case starts from a clean health/budget state: a previous case that failed every provider
    // puts them all in cooldown, and the next case would then measure nothing (0 calls).
    r.resetHealth();
    r.resetBudget();
    let calls = 0;
    const delays = [];
    const fetchImpl = async () => {
      calls += 1;
      return script(calls);
    };
    const res = await r.callAI(msgs, { fetchImpl, sleep: async (ms) => { delays.push(ms); }, ...extra });
    return { res, calls, delays };
  };

  // 1. A 500 then a good answer: retried once on the same provider, then succeeds.
  const transient = await run((n) => (n === 1 ? mk(500, {}) : mk(200, okBody)));
  // 2. A 401: a definite refusal — no retry at all.
  const refused = await run(() => mk(401, {}), { cap: 'text' });
  // 3. Everything 500: capped at maxAttempts per provider, no runaway loop.
  const alwaysDown = await run(() => mk(500, {}));
  // 4. A timeout (abort) is transient, so it is retried.
  const aborted = await run((n) => { if (n === 1) { const e = new Error('timeout'); throw e; } return mk(200, okBody); });

  const usable = r.route('text').filter((c) => c.usable).length;
  return {
    transient: { ok: transient.res.ok, attempts: transient.res.attempts, retries: transient.res.retries, calls: transient.calls, delays: transient.delays },
    refused: { ok: refused.res.ok, why: refused.res.why, retries: refused.res.retries, calls: refused.calls, attempts: (refused.res.tried || []).filter((t) => t.attempt != null).map((t) => t.attempt) },
    alwaysDown: { ok: alwaysDown.res.ok, why: alwaysDown.res.why, message: alwaysDown.res.message, calls: alwaysDown.calls, usable, retries: alwaysDown.res.retries },
    aborted: { ok: aborted.res.ok, retries: aborted.res.retries },
    missingKey: r.explainFailure([{ provider: 'x', skipped: 'مش متحقق · محتاج مفتاح' }, { provider: 'y', skipped: 'محتاج مفتاح' }]),
    unverified: r.explainFailure([{ provider: 'x', skipped: 'مش متحقق' }]),
    isTransient: { 500: r.isTransient('http-500'), 429: r.isTransient('http-429'), 401: r.isTransient('http-401'), 404: r.isTransient('http-404'), timeout: r.isTransient('timeout') }
  };
});

check('a transient 500 is retried on the same provider and then succeeds', out.transient.ok && out.transient.attempts === 2 && out.transient.retries === 1, `attempts ${out.transient.attempts} · retries ${out.transient.retries}`);
check('the retry waits before trying again, it does not hammer', out.transient.delays.length === 1 && out.transient.delays[0] >= 300, `waited ${out.transient.delays.join(',')}ms`);
check('a 401 is never retried', out.refused.ok === false && out.refused.retries === 0 && out.refused.attempts.length > 0 && out.refused.attempts.every((a) => a === 1), `${out.refused.calls} calls · attempts per provider: ${out.refused.attempts.join(',') || 'none'}`);
check('when everything is down the attempts are capped, not endless', out.alwaysDown.usable > 0 && out.alwaysDown.calls > 0 && out.alwaysDown.calls <= out.alwaysDown.usable * 2, `${out.alwaysDown.calls} calls for ${out.alwaysDown.usable} usable providers`);
check('a network abort counts as transient and is retried', out.aborted.ok && out.aborted.retries === 1, `retries ${out.aborted.retries}`);
check('500 and 429 and timeouts are transient; 401 and 404 are not', out.isTransient[500] && out.isTransient[429] && out.isTransient.timeout && !out.isTransient[401] && !out.isTransient[404], JSON.stringify(out.isTransient));
check('a missing key gets a message that says where to put it, not a bare failure', out.missingKey.why === 'missing-key' && /مفتاح/.test(out.missingKey.message), out.missingKey.message);
check('an unverified provider says so in its own words', out.unverified.why === 'unverified' && out.unverified.message.length > 5, out.unverified.message);
check('when providers actually failed, the message names them instead of blaming a missing key', out.alwaysDown.why === 'no-provider' && /http-500/.test(out.alwaysDown.message), out.alwaysDown.message.slice(0, 90));
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
