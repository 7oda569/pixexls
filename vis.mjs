import puppeteer from 'puppeteer-core';
import { readFileSync } from 'fs';
const b64 = readFileSync('/workspace/pixexls/tests/fixtures-ref.png').toString('base64');
const img = `data:image/png;base64,${b64}`;
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'domcontentloaded' });
const out = await p.evaluate(async (img) => {
  const targets = [
    { name: 'pollinations-text', url: 'https://text.pollinations.ai/openai', model: 'openai' },
    { name: 'pollinations-gen', url: 'https://gen.pollinations.ai/v1/chat/completions', model: 'openai' },
    { name: 'kilo-vision', url: 'https://ai-gateway.kilo.ai/api/v1/chat/completions', model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free' }
  ];
  const res = [];
  for (const t of targets) {
    const t0 = Date.now();
    try {
      const r = await fetch(t.url, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: t.model, max_tokens: 220, messages: [{ role: 'user', content: [
          { type: 'text', text: 'إيه اللي في الصورة دي؟ اوصفها كمصمم جرافيك: الألوان، التباين، التوازن، الخط. وقول لو فيه حاجة مش موجودة في الصورة.' },
          { type: 'image_url', image_url: { url: img } }
        ] }] })
      });
      const txt = await r.text();
      let j = null; try { j = JSON.parse(txt); } catch {}
      const content = j?.choices?.[0]?.message?.content;
      res.push({ name: t.name, status: r.status, ms: Date.now() - t0, vision: typeof content === 'string' ? content.slice(0, 300) : (typeof content === 'object' ? JSON.stringify(content).slice(0, 200) : txt.slice(0, 160)) });
    } catch (e) { res.push({ name: t.name, status: 'NETWORK', err: String(e).slice(0, 80) }); }
  }
  return res;
}, img);
for (const r of out) console.log(JSON.stringify(r, null, 1));
await b.close();
