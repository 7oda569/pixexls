import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const b = await puppeteer.launch({ executablePath:'/opt/google/chrome/chrome', headless:'new', args:['--no-sandbox'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(),'pxd146b-')) });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil:'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.store?.doc);
console.log(JSON.stringify(await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const pb = await import(new URL('js/engines/path-boolean.js', document.baseURI).href);
  s.doc.layers = [];
  s.addLayer('shape', { shape:'rect', x:100,y:100,w:120,h:120, fill:'#2b6fd9' });
  const A = s.doc.layers[0];
  s.addLayer('shape', { shape:'ellipse', x:160,y:160,w:120,h:120, fill:'#2b6fd9' });
  const B = s.doc.layers[1];
  const ca = pb.layerContours(A), cb = pb.layerContours(B);
  const uni = pb.booleanContours(ca, cb, 'union');
  return { A:{x:A.x,y:A.y,w:A.w,h:A.h,t:A.type,shape:A.shape}, B:{x:B.x,y:B.y,w:B.w,h:B.h,t:B.type,shape:B.shape},
           caN: ca.map(c=>c.length), cbN: cb.map(c=>c.length), cb0: cb[0]?.slice(0,2), uni: uni.map(l=>l.length) };
})));
await b.close();
