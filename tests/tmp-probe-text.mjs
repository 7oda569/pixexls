import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 1200, height: 900 });
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await new Promise(r=>setTimeout(r,800));
console.log(JSON.stringify(await p.evaluate(async () => {
  const { store } = window.__pixexls;
  const te = await import(new URL('js/engines/text-engine.js', document.baseURI).href);
  store.resizeCanvas(1080, 1350);
  const l = store.addLayer('text', { name: 'T' });
  store.updateLayer(l.id, { x: 60, y: 60, w: 900, h: 300, text: 'مرحبا 2026\nسطر تاني', fontSize: 96, fill: '#FF3B30' }, { label: 't', coalesce: false });
  const layer = store.doc.layers.find((x) => x.id === l.id);
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0,0,1080,1350);
  const inkOf = () => { const d = ctx.getImageData(0,0,1080,1350).data; let n=0; for (let i=0;i<d.length;i+=4) if (d[i]<200||d[i+1]<200||d[i+2]<200) n++; return n; };
  ctx.fillStyle = '#000'; ctx.font = '48px sans-serif'; ctx.fillText('probe', 40, 40);
  const control = inkOf();
  ctx.fillStyle = '#fff'; ctx.fillRect(0,0,1080,1350);
  let err = '';
  try { ctx.save(); ctx.translate(layer.x, layer.y); te.drawRichText(ctx, layer); ctx.restore(); } catch (e) { err = String(e.message); }
  const drawn = inkOf();
  // and the layer's own text path used by the renderer for plain text
  let plain = 0;
  try { ctx.fillStyle = '#fff'; ctx.fillRect(0,0,1080,1350); ctx.save(); ctx.translate(layer.x, layer.y);
    const lay = te.layoutText(layer); ctx.fillStyle = '#FF3B30'; ctx.font = `${layer.size}px sans-serif`;
    lay.lines.forEach((ln, i) => ctx.fillText(ln, 4, 40 + i * lay.lineH)); ctx.restore(); plain = inkOf(); } catch (e) { plain = -1; }
  return { control, drawn, err, plain, hasDrawRich: typeof te.drawRichText, segCount: te.parseSegments(layer).length, keys: Object.keys(layer).slice(0, 14) };
}), null, 1));
await b.close();
