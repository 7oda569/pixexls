import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args:['--no-sandbox'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(),'pxd-')) });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.store?.doc);
console.log(JSON.stringify(await p.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.layers = []; s.doc.background='color'; s.doc.backgroundColor='#ffffff';
  s.addLayer('shape', { shape:'rect', x:0,y:0,w:400,h:400, fill:'#d92b2b' });
  const L = s.doc.layers[0];
  const ee = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const flat = ee.flatten(s.doc, { scale:1 });
  const g = (cv,x,y)=>{const d=cv.getContext('2d').getImageData(x,y,1,1).data;return [d[0],d[1],d[2]];};
  return { layer: {x:L.x,y:L.y,w:L.w,h:L.h,fill:L.fill,shape:L.shape,type:L.type}, a00:g(flat,5,5), a200:g(flat,200,200), a400:g(flat,400,400) };
}), null, 1));
await b.close();
