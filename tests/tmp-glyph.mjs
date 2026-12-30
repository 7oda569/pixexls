import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const out = await p.evaluate(async () => {
  const t = await import(new URL('js/engines/text-engine.js', document.baseURI).href);
  const fam = t.fontStack('Cairo');
  const cv = document.createElement('canvas'); cv.width = 200; cv.height = 60;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const sig = (ch) => {
    ctx.clearRect(0, 0, 200, 60);
    ctx.font = `48px ${fam}`;
    ctx.fillStyle = '#000';
    ctx.fillText(ch, 10, 45);
    const d = ctx.getImageData(0, 0, 200, 60).data;
    let n = 0, sum = 0;
    for (let i = 3; i < d.length; i += 4) { if (d[i] > 40) { n++; sum += i; } }
    return { w: Math.round(ctx.measureText(ch).width * 100) / 100, ink: n, key: n + ':' + sum };
  };
  const notdef = sig('\uE000');
  return { fam, notdef, pipe: sig('|'), letter: sig('ا'), digit: sig('٣'), bullet: sig('●'), div: sig('÷') };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
