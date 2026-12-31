// The text assistant now answers from the user's own Worker (free, no key), with the configured model
// as the fallback. The real call is only asserted on the published origin, because the Worker accepts
// exactly that origin and a local run would be measuring CORS, not the feature.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
const PUBLISHED = 'https://7oda569.github.io';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844 });
await p.setCacheEnabled(false);
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });

const out = await p.evaluate(async (published) => {
  const pt = await import('./js/engines/proxy-text.js');
  const eng = await import('./js/engines/ai-engine.js');
  const mk = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

  const fake429 = await pt.generateText({ prompt: 'x', fetchImpl: async () => mk(429, { error: 'rate' }) });
  const fake403 = await pt.generateText({ prompt: 'x', fetchImpl: async () => mk(403, { error: 'origin_not_allowed' }) });
  const fakeOk = await pt.generateText({ prompt: 'x', fetchImpl: async () => mk(200, { ok: true, ms: 120, model: 'm', result: { choices: [{ message: { content: 'أهلاً' } }] } }) });
  const mapped = pt.messagesToPrompt([{ role: 'system', content: 'S' }, { role: 'user', content: 'U1' }, { role: 'user', content: 'U2' }]);

  let real = null;
  if (location.origin === published) {
    const t0 = Date.now();
    real = await pt.generateText({ prompt: 'اكتب سطر تسويقي قصير لصورة قهوة', maxTokens: 120 });
    real.wall = Date.now() - t0;
  }

  let enhance = null;
  if (location.origin === published) enhance = await eng.enhancePrompt('قهوة على ترابيزة خشب', 'image');

  return {
    isPublished: location.origin === published,
    fake429: { reason: fake429.reason, message: fake429.message },
    fake403: { reason: fake403.reason, message: fake403.message },
    fakeOk: { ok: fakeOk.ok, text: fakeOk.text, provider: fakeOk.provider },
    mapped,
    real,
    enhance: enhance ? { ok: enhance.ok, provider: enhance.provider, len: String(enhance.text || '').length } : null
  };
}, PUBLISHED);

check('the prompt is split into system and user turns, not merged into one', out.mapped.system === 'S' && out.mapped.prompt.includes('U1') && out.mapped.prompt.includes('U2'), JSON.stringify(out.mapped));
check('a 429 says the rate limit in words', out.fake429.reason === 'rateLimited' && /٣٠ طلب/.test(out.fake429.message), out.fake429.message);
check('a 403 says the origin is not allowed', out.fake403.reason === 'originNotAllowed' && /أصل غير مسموح/.test(out.fake403.message), out.fake403.message);
check('a good answer comes back as text, marked as the Worker', out.fakeOk.ok && out.fakeOk.text === 'أهلاً' && out.fakeOk.provider === 'worker', out.fakeOk.text);
if (out.isPublished) {
  check('a real answer comes back from the published site', out.real && out.real.ok === true, out.real ? `${out.real.reason || ''} ${out.real.model} ${out.real.ms}ms` : 'no call');
  check('the real answer is Arabic text of real length', out.real && out.real.text.length > 10, out.real ? `${out.real.text.length} chars · round trip ${out.real.wall}ms` : '');
  check('the prompt enhancer uses the Worker when nothing else is configured', out.enhance && out.enhance.ok && out.enhance.provider === 'worker', out.enhance ? `${out.enhance.provider} · ${out.enhance.len} chars` : 'no result');
} else {
  console.log('SKIP  the three real-call checks (this run is not on the published origin)');
}

// The counter must say it is an estimate, as decided.
await p.evaluate(() => window.__pixexls?.shell?.ui?.openSheet?.('ai'));
await new Promise((r) => setTimeout(r, 1200));
const quota = await p.evaluate(() => { const el = document.querySelector('#ai-quota'); return el ? el.textContent.trim() : ''; });
check('the free-image counter is labelled as an estimate', /تقديري|estimated/.test(quota), quota);
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
