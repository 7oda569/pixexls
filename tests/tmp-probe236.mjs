import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'domcontentloaded' });
await new Promise(r=>setTimeout(r,800));
console.log(JSON.stringify(await p.evaluate(async () => {
  const out = {};
  for (const f of ['js/vendor/kilo-client.js','js/engines/ai-design.js','js/ui/sheets/ai-kilo-sheet.js','js/ui/doc-tabs.js','js/engines/task-queue.js','js/engines/net-state.js']) {
    try { await import(new URL(f, document.baseURI).href); out[f] = 'ok'; }
    catch (e) { out[f] = String(e.message || e).slice(0,120); }
  }
  return out;
}), null, 1));
await b.close();
