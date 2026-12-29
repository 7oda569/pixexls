import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setBypassServiceWorker(true).catch(()=>{});
await p.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await p.evaluate(() => document.querySelector('#fr-skip')?.click());
await new Promise(r=>setTimeout(r,500));
const out = await p.evaluate(async () => {
  const { store } = window.__pixexls;
  const ids = [];
  for (const [x,y,w,h] of [[40,60,220,140],[600,420,300,180],[900,120,160,160],[200,700,260,120]]) {
    const l = store.addLayer('shape', { name:'sl', shape:'rect' });
    store.updateLayer(l.id, { x,y,w,h, fill:'#4FD1C5' }, { label:'s', coalesce:false });
    ids.push(l.id);
  }
  store.selectedLayerIds = ids.slice(); store.bus.emit('selection:changed');
  await window.__pixexls.shell.ui.openSheet('smartLayout');
  await new Promise(r=>setTimeout(r,300));
  document.querySelector('#sl-modes [data-mode="grid"]').click();
  document.querySelector('#sl-cols').value = '2';
  document.querySelector('#sl-apply').click();
  await new Promise(r=>setTimeout(r,300));
  const hasLayout = !!store.doc.smartLayout;
  const layoutIds = store.doc.smartLayout?.ids;
  const res = store.resizeCanvas(620, 900);
  const after = store.doc.layers.filter(l=>ids.includes(l.id)).map(l=>[l.x,l.y,l.w,l.h]);
  return { hasLayout, layoutIds, res, after, hasAfter: !!store.doc.smartLayout };
});
console.log(JSON.stringify(out));
await b.close();
