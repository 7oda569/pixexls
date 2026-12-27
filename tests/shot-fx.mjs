import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox'], userDataDir: '/tmp/pxfxshot' });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto('http://127.0.0.1:8165/index.html', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1500));
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const s = store.addLayer('shape');
  store.updateLayer(s.id, { shape: 'rect', fill: '#2b6cb0', w: 420, h: 420, x: 330, y: 300, radius: 40 }, { label: 'setup' });
  store.setLayerEffect(s.id, 'shadow', { on: true, blur: 26, dy: 22, opacity: 0.6 });
  store.setLayerEffect(s.id, 'stroke', { on: true, color: '#ffffff', width: 8 });
  store.setLayerEffect(s.id, 'glow', { on: true, color: '#e8b464', blur: 34, opacity: 0.9 });
});
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/152-effects-canvas.png' });
await page.evaluate(() => window.__pixexls.ui.openSheet('layers'));
await new Promise((r) => setTimeout(r, 900));
// scroll the sheet to the effects section
await page.evaluate(() => {
  const body = document.querySelector('#sheet-body');
  if (body) body.scrollTop = body.scrollHeight;
});
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/153-effects-panel.png' });
await browser.close();
