import puppeteer from 'puppeteer-core';
const targets = [
  { name: 'kilo-gateway', url: 'https://ai-gateway.kilo.ai/api/v1/chat/completions', model: 'liquid/lfm-3-1.7b:free' },
  { name: 'kilo-gateway-2', url: 'https://ai-gateway.kilo.ai/api/v1/chat/completions', model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free' },
  { name: 'pollinations-gen', url: 'https://gen.pollinations.ai/v1/chat/completions', model: 'openai' },
  { name: 'pollinations-text', url: 'https://text.pollinations.ai/openai', model: 'openai' },
  { name: 'llm7', url: 'https://api.llm7.io/v1/chat/completions', model: 'gpt-4o-mini' },
  { name: 'ovh-anon', url: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions', model: 'Olala-v1.0-mini-7A1B' },
];
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'domcontentloaded' });
const out = await p.evaluate(async (targets) => {
  const res = [];
  for (const t of targets) {
    const started = Date.now();
    try {
      const r = await fetch(t.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: t.model, messages: [{ role: 'user', content: 'Reply with the single word: ok' }], max_tokens: 20 })
      });
      const text = await r.text();
      let json = null;
      try { json = JSON.parse(text); } catch {}
      res.push({ name: t.name, status: r.status, ms: Date.now() - started, ct: r.headers.get('content-type') || '', json: !!json, sample: (json ? (json.choices?.[0]?.message?.content || json.error?.message || JSON.stringify(json).slice(0, 100)) : text.slice(0, 100)).replace(/\s+/g, ' ') });
    } catch (e) {
      res.push({ name: t.name, status: 'NETWORK', ms: Date.now() - started, err: String(e).slice(0, 90) });
    }
  }
  return res;
}, targets);
for (const r of out) console.log(JSON.stringify(r));
await b.close();
