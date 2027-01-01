import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({ width: 412, height: 900 });
await p.goto('http://127.0.0.1:8124/', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 2500));
const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const store = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 400; c.height = 1600;
  const x = c.getContext('2d');
  for (let i = 0; i < 1600; i += 20) { x.fillStyle = `hsl(${i % 360},70%,50%)`; x.fillRect(0, i, 400, 20); }
  const l = store.addImageLayer(c.toDataURL('image/png'), 400, 1600, 'طويل'); l.y = 300;
  store.commit('s', { coalesce: false }); await w(700);
  await window.__pixexls.ui.openSheet('psdClean'); await w(700);
  document.querySelector('#pc-apply').click();
  const t0 = Date.now(); let size = '';
  while (Date.now() - t0 < 30000) { await new Promise((r) => setTimeout(r, 400)); size = document.querySelector('#pc-size')?.textContent || ''; if (size) break; }
  await new Promise((r) => setTimeout(r, 400));
  return { size, state: document.querySelector('#pc-state')?.textContent, steps: document.querySelector('#pc-steps')?.innerText };
});
console.log(JSON.stringify(out));
await b.close();
