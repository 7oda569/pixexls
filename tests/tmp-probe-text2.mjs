import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await new Promise(r=>setTimeout(r,600));
console.log(JSON.stringify(await p.evaluate(async () => {
  const te = await import(new URL('js/engines/text-engine.js', document.baseURI).href);
  const mk = (over) => Object.assign({ id:'x', type:'text', text:'abc 123', w:400, h:120, size:40, lineHeight:1.35, fill:'#000', font: 'Amiri', direction:'ltr', align:'center', x:0, y:0 }, over);
  const ink = (layer) => {
    const cv = document.createElement('canvas'); cv.width=400; cv.height=120;
    const ctx = cv.getContext('2d');
    ctx.fillStyle='#fff'; ctx.fillRect(0,0,400,120);
    try { te.drawRichText(ctx, layer); } catch(e) { return 'ERR:'+e.message; }
    const d = ctx.getImageData(0,0,400,120).data; let n=0;
    for (let i=0;i<d.length;i+=4) if (d[i]<200) n++;
    return n;
  };
  const out = {};
  out.plainLtr = ink(mk({}));
  out.plainRtl = ink(mk({ direction:'rtl', text:'مرحبا' }));
  out.noClip = (() => { // same layer, but drawn with a manual save/clip test
    const cv = document.createElement('canvas'); cv.width=400; cv.height=120;
    const ctx = cv.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,400,120);
    ctx.save(); ctx.beginPath(); ctx.rect(0,0,400,120); ctx.clip();
    ctx.fillStyle='#000'; ctx.font='40px sans-serif'; ctx.textBaseline='middle'; ctx.fillText('abc', 20, 60); ctx.restore();
    const d = ctx.getImageData(0,0,400,120).data; let n=0; for (let i=0;i<d.length;i+=4) if (d[i]<200) n++; return n;
  })();
  out.segs = te.parseSegments(mk({})).map(s => ({ text: s.text.slice(0,8), styleKeys: Object.keys(s.style||{}), size: s.style?.size }));
  out.font = te.fontString({ size: 40 }, mk({}));
  return out;
}), null, 1));
await b.close();
