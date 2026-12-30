import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 3000));
const out = await p.evaluate(async () => {
  const te = await import(new URL('js/engines/text-engine.js', document.baseURI).href);
  const cv = document.createElement('canvas'); cv.width = 160; cv.height = 160;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const sig = (ch) => {
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.font = '96px ' + te.fontStack('Cairo');
    ctx.fillStyle = '#000'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    ctx.fillText(ch, 80, 80);
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    let hash = 0, ink = 0, minX = 999, maxX = -1, minY = 999, maxY = -1;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      const a = d[(y * cv.width + x) * 4 + 3];
      if (a > 40) { ink++; hash = (hash * 31 + x * 7 + y * 13) | 0; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    return { hash, ink, w: maxX - minX + 1, h: maxY - minY + 1 };
  };
  const notdef = sig('\uFFFF');
  const ranges = [[0x20, 0x7e], [0xa0, 0xff], [0x2000, 0x206f], [0x0600, 0x06ff], [0x2190, 0x21ff], [0x2500, 0x257f]];
  const tofu = [];
  for (const [a, z] of ranges) {
    for (let cp = a; cp <= z; cp++) {
      const ch = String.fromCodePoint(cp);
      const s = sig(ch);
      if (s.ink > 0 && s.hash === notdef.hash && s.w === notdef.w && s.h === notdef.h) tofu.push('U+' + cp.toString(16).toUpperCase().padStart(4, '0'));
    }
  }
  return { notdef: { w: notdef.w, h: notdef.h, ink: notdef.ink }, tofuCount: tofu.length, tofu: tofu.slice(0, 80), stack: te.fontStack('Cairo') };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
