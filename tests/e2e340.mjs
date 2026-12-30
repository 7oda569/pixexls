// «شوف التصميم وعلّق»: the design goes out as a picture, and when no vision model can answer the
// panel says why instead of pretending.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2400));
await page.evaluate(async () => { const m = await import(new URL('js/ui/first-run.js', document.baseURI).href); m.dismissFirstRun?.(); });
await new Promise(r => setTimeout(r, 300));

// give the document something to look at
await page.evaluate(() => {
  const s = window.__pixexls.store;
  const id = s.addLayer('shape');
  const layer = s.doc.layers.find((l) => l.id === (id && id.id ? id.id : id)) || s.active;
  layer.x = 80; layer.y = 80; layer.w = 400; layer.h = 300;
  layer.fill = '#e11d48'; layer.shape = 'rect'; layer.rev = (layer.rev || 0) + 1;
  s.commit('shape');
});

await page.evaluate(() => window.__pixexls.ui.openSheet('ai'));
await new Promise(r => setTimeout(r, 900));

const btn = await page.evaluate(() => {
  const b = document.getElementById('ai-look');
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, onTop: !!el && (el === b || el.contains(el)) };
});
check('the "look at the design" button is on screen and reachable', !!btn && btn.onTop, JSON.stringify(btn));

// Stub the network so we can see exactly what would be sent.
await page.evaluate(() => {
  window.__sent = null;
  const real = window.fetch;
  window.fetch = async (url, opts) => {
    const u = String(url);
    if (/chat\/completions/.test(u)) {
      window.__sent = { url: u, body: opts && opts.body ? String(opts.body) : '' };
      return new Response(JSON.stringify({ choices: [{ message: { content: 'التصميم مستطيل أحمر على خلفية فاتحة.' } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return real(url, opts);
  };
});
if (btn) { await page.mouse.click(btn.x, btn.y); }
await new Promise(r => setTimeout(r, 3000));
const sent = await page.evaluate(() => {
  if (!window.__sent) return null;
  const body = JSON.parse(window.__sent.body);
  const parts = body.messages[0].content;
  return {
    url: window.__sent.url,
    isArray: Array.isArray(parts),
    kinds: Array.isArray(parts) ? parts.map((p) => p.type) : null,
    imageIsDataUrl: Array.isArray(parts) ? String((parts.find((p) => p.type === 'image_url') || {}).image_url?.url || '').startsWith('data:image/jpeg') : false
  };
});
const answer = await page.evaluate(() => {
  const a = document.getElementById('ai-look-answer');
  const n = document.getElementById('ai-look-note');
  return { text: a ? a.textContent.trim() : '', note: n ? n.textContent.trim() : '' };
});
if (sent) {
  check('the request carries the picture as content parts', sent.isArray && sent.kinds.includes('image_url'), JSON.stringify(sent));
  check('the picture is a JPEG data URL', sent.imageIsDataUrl === true, String(sent.imageIsDataUrl));
  check('the answer is shown in the panel', /مستطيل/.test(answer.text), JSON.stringify(answer).slice(0, 160));
} else {
  // No vision provider has a key on this machine, so nothing is sent — and the panel has to say that.
  console.log('SKIP  request payload — no vision provider with a key, so nothing was sent');
  console.log('SKIP  answer shown — no model answered');
  check('with no vision key nothing is sent and the panel names the reason',
    /مفتاح|key/.test(answer.note) && answer.text === '', JSON.stringify(answer).slice(0, 200));
}

// With the network refusing, the panel must explain instead of staying silent.
await page.evaluate(() => {
  window.fetch = async (url) => {
    if (/chat\/completions/.test(String(url))) return new Response('nope', { status: 500 });
    return new Response('', { status: 200 });
  };
});
const btn2 = await page.evaluate(() => {
  const b = document.getElementById('ai-look');
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
await page.mouse.click(btn2.x, btn2.y);
await new Promise(r => setTimeout(r, 4000));
const failure = await page.evaluate(() => {
  const n = document.getElementById('ai-look-note');
  return n ? n.textContent.trim() : '';
});
check('a failing provider is explained, not swallowed', /مفيش موديل|فشل|No vision|Failed/.test(failure), failure);
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
