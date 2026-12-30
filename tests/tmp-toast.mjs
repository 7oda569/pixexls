import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
await p.setViewport({ width: 1280, height: 900 });
await p.goto('https://7oda569.github.io/pixexls/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2600));
await p.evaluate(async () => {
  const s = window.__pixexls.store;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.doc.width = 600; s.doc.height = 400; s.doc.background = 'transparent';
  const id = s.addLayer('text');
  const l = s.doc.layers.find((x) => x.id === (id && id.id ? id.id : id)) || s.active;
  l.text = 'Pixexls'; l.x = 40; l.y = 120; l.w = 520; l.h = 140; l.fontSize = 96; l.color = '#ffffff';
  l.rev = (l.rev || 0) + 1; s.commit('text');
  await window.__pixexls.ui.exportAs('png', 0.9, { scale: 1, transparent: false });
});
await new Promise(r => setTimeout(r, 120));
const box = await p.evaluate(() => {
  const el = document.getElementById('toast');
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return { x: r.x, y: r.y, w: r.width, h: r.height, op: cs.opacity, vis: cs.visibility, text: el.textContent.trim().slice(0, 40), cls: el.className };
});
console.log(JSON.stringify(box));
await p.screenshot({ path: '/downloads/toast-full.png' });
await b.close();
