import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
p.on('pageerror', e => console.log('PAGEERR:', String(e&&e.message||e).slice(0,200)));
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await new Promise(r=>setTimeout(r,1200));
console.log(JSON.stringify(await p.evaluate(() => {
  const v = window.__pixexls.view || window.__pixexls.shell?.view;
  const stage = document.querySelector('.stage, #stage, .canvas-stage');
  const wrap = document.querySelector('.wrap, #canvas-wrap');
  const before = { zoom: window.__pixexls.store.view.zoom, panX: window.__pixexls.store.view.panX, panY: window.__pixexls.store.view.panY,
    stage: stage ? stage.getBoundingClientRect().toJSON() : null, wrap: wrap ? wrap.getBoundingClientRect().toJSON() : null,
    fitBtn: !!document.querySelector('#btn-zoom-fit'), fitBtn2: !!document.querySelector('#btn-zoom-fit-2'),
    scrollW: document.querySelector('.stage, #stage, .canvas-stage')?.scrollWidth };
  try { v?.fit?.(); } catch (e) { before.err = String(e.message); }
  before.after = { zoom: window.__pixexls.store.view.zoom, panX: window.__pixexls.store.view.panX };
  return before;
}), null, 1));
await p.screenshot({ path: '/tmp/probe-mobile.png' });
await b.close();
