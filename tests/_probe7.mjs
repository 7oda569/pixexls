import puppeteer from 'puppeteer-core';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox'], userDataDir: '/tmp/pxprobe8' });
const page = await browser.newPage();
await page.setCacheEnabled(false);
await page.goto('https://7oda569.github.io/pixexls/index.html', { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(700);
const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const E = await import(new URL('js/engines/export-engine.js', location.href).href);
  store.newDocument({ name: 't', width: 200, height: 200, background: 'transparent' });
  const c = document.createElement('canvas'); c.width = 200; c.height = 200;
  c.getContext('2d').fillStyle = '#ff0000'; c.getContext('2d').fillRect(0, 0, 200, 200);
  const layer = store.addImageLayer(c.toDataURL('image/png'), 200, 200, 'أحمر');
  const redPixels = async () => {
    const img = await E.exportImage(store.doc, 'png', 0.92, { scale: 1, transparent: false });
    const bmp = await createImageBitmap(img.blob);
    const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
    const cx = cv.getContext('2d'); cx.drawImage(bmp, 0, 0);
    const d = cx.getImageData(0, 0, cv.width, cv.height).data;
    let red = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 80) red++;
    return red;
  };
  const visibleRed = await redPixels();
  layer.hidden = true;
  const hiddenRed = await redPixels();
  layer.hidden = false;
  layer.locked = true;
  let del = 'noDelete', afterDel = store.doc.layers.length, move = 'noUpdate';
  if (store.deleteLayer) { del = store.deleteLayer(layer.id); afterDel = store.doc.layers.length; }
  if (store.updateLayer) move = store.updateLayer(layer.id, { x: 50, y: 50 });
  const moved = store.doc.layers.find((l) => l.id === layer.id);
  return { visibleRed, hiddenRed, del: String(del && del.ok !== undefined ? JSON.stringify(del) : del), afterDel, move: String(move && move.ok !== undefined ? JSON.stringify(move) : move), x: moved && moved.x };
});
console.log(JSON.stringify(out));
await browser.close();
