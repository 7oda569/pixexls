import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 900 });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2300));
const out = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  // dark background so white text is visible in BOTH pictures
  s.doc.width = 600; s.doc.height = 600;
  s.doc.background = 'color'; s.doc.backgroundColor = '#101827';
  const id = s.addLayer('text');
  const l = s.doc.layers.find(x => x.id === (id && id.id ? id.id : id)) || s.active;
  l.text = 'Pixexls'; l.x = 40; l.y = 240; l.w = 520; l.h = 140; l.fontSize = 120; l.color = '#ffffff';
  l.rev = (l.rev || 0) + 1;
  s.commit('text');
  const { flatten } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const count = (dataUrl) => {
    const img = new Image();
    return new Promise((res) => {
      img.onload = () => {
        const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
        const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
        const d = cx.getImageData(0, 0, cv.width, cv.height).data;
        let nonBg = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] > 120 && d[i+1] > 120 && d[i+2] > 120) nonBg++;
        res({ nonBg, w: cv.width, h: cv.height });
      };
      img.src = dataUrl;
    });
  };
  const before = flatten(s.doc, { opaque: true, scale: 1 }).toDataURL('image/png');
  const beforeStats = await count(before);
  s.setFilters({ chroma: 60 });
  const after = flatten(s.doc, { opaque: true, scale: 1 }).toDataURL('image/png');
  const afterStats = await count(after);
  return { before, after, beforeStats, afterStats };
});
fs.writeFileSync('/downloads/chroma-before.png', Buffer.from(out.before.split(',')[1], 'base64'));
fs.writeFileSync('/downloads/chroma-after.png', Buffer.from(out.after.split(',')[1], 'base64'));
console.log(JSON.stringify({ before: out.beforeStats, after: out.afterStats }));
await b.close();
