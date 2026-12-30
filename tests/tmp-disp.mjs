import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 900 });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const out = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const { flatten } = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  s.doc.width = 600; s.doc.height = 600; s.doc.background = 'color'; s.doc.backgroundColor = '#101827';
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const id = s.addLayer('text');
  const l = s.doc.layers.find(x => x.id === (id && id.id ? id.id : id)) || s.active;
  l.text = 'Pixexls'; l.x = 40; l.y = 240; l.w = 520; l.h = 140; l.fontSize = 120; l.color = '#ffffff';
  l.rev = (l.rev || 0) + 1; s.commit('text');
  const grab = () => {
    const cv = flatten(s.doc, { opaque: true, scale: 1 });
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    return { d: Array.from(d), w: cv.width, h: cv.height };
  };
  s.setFilters({ disp: 0 }); const a = grab();
  s.setFilters({ disp: 30 }); const b30 = grab();
  s.setFilters({ disp: 80 }); const b80 = grab();
  const diff = (x, y) => { let n = 0; for (let i = 0; i < x.d.length; i += 4) if (x.d[i] !== y.d[i] || x.d[i+1] !== y.d[i+1] || x.d[i+2] !== y.d[i+2]) n++; return n; };
  const white = (o) => { let n = 0; for (let i = 0; i < o.d.length; i += 4) if (o.d[i] > 200 && o.d[i+1] > 200 && o.d[i+2] > 200) n++; return n; };
  return { w: a.w, diff30: diff(a, b30), diff80: diff(a, b80), white0: white(a), white80: white(b80) };
});
console.log(JSON.stringify(out));
await b.close();
