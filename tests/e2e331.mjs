// The phone's timeline must actually export. The panel existed but had no GIF button, and it
// refused to open at all when no layer was selected.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2400));

// The welcome card is a takeover and it covers the editor tabs on a phone; dismiss it the way a
// person does before touching the panel.
const card = await page.evaluate(() => {
  const el = document.getElementById('first-run');
  if (!el) return 'none';
  const btns = [...el.querySelectorAll('button')].map((b) => b.textContent.trim());
  return { visible: getComputedStyle(el).display !== 'none', btns };
});
if (card && card !== 'none' && card.visible) {
  // Dismiss it the way a person does: a real click on the card's «don't show again» button.
  const dismiss = await page.evaluate(() => {
    const b = [...document.querySelectorAll('#first-run button')].find((x) => /متشوفهاش|don't show|never/i.test(x.textContent));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (dismiss) { await page.mouse.click(dismiss.x, dismiss.y); await new Promise(r => setTimeout(r, 600)); }
}
console.log('welcome card:', JSON.stringify(card));

// Open the timeline tab with a real tap.
const tab = await page.evaluate(() => {
  const b = document.querySelector('[data-mtab="timeline"]');
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height,
    onTop: !!el && (el === b || b.contains(el)), hit: el ? (el.id || el.className || el.tagName) : 'nothing' };
});
check('the phone has a timeline tab', !!tab && tab.h > 10, JSON.stringify(tab));
if (tab) { await page.mouse.click(tab.x, tab.y); await new Promise(r => setTimeout(r, 700)); }

const panel = await page.evaluate(() => {
  const gif = document.getElementById('mtl-gif');
  const add = document.getElementById('mtl-add');
  const body = document.getElementById('mep-body');
  return {
    gif: gif ? { h: Math.round(gif.getBoundingClientRect().height), disabled: gif.disabled, text: gif.textContent.trim() } : 'absent',
    add: !!add,
    bodyText: body ? body.textContent.slice(0, 60) : ''
  };
});
check('the timeline opens on a phone', panel.add && !/مفيش طبقة|no layer/i.test(panel.bodyText), JSON.stringify(panel).slice(0, 160));
check('there is a GIF export button on the phone', panel.gif !== 'absent' && panel.gif.h > 10, JSON.stringify(panel.gif));

// Two frames, then a real GIF export.
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 320; s.doc.height = 320;
  const id = s.addLayer('shape');
  const layer = s.doc.layers.find((l) => l.id === (id && id.id ? id.id : id)) || s.active;
  layer.x = 40; layer.y = 40; layer.w = 200; layer.h = 200;
  layer.fill = '#e11d48'; layer.shape = 'rect'; layer.rev = (layer.rev || 0) + 1;
  s.commit('shape');
  s.saveCurrentFrame(); s.addFrame();
  window.__pixexls.mobile.renderEditorTab();
});
await new Promise(r => setTimeout(r, 500));
const btn = await page.evaluate(() => {
  const b = document.getElementById('mtl-gif');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, disabled: b.disabled };
});
check('the GIF button is enabled with frames present', !!btn && !btn.disabled, JSON.stringify(btn));
// Every export button must be the thing a tap lands on, without hunting for it by scrolling.
const coverage = await page.evaluate(() => {
  const out = [];
  for (const id of ['mtl-video', 'mtl-gif', 'mtl-mp4', 'mtl-save', 'mtl-key']) {
    const el = document.getElementById(id);
    if (!el) { out.push({ id, ok: false, hit: 'missing' }); continue; }
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    out.push({ id, ok: !!hit && (hit === el || el.contains(hit)), hit: hit ? (hit.id || hit.className) : 'none' });
  }
  return out;
});
check('every export button is on top where it is drawn',
  coverage.every((c) => c.ok), JSON.stringify(coverage.filter((c) => !c.ok)) || 'all clear');

// Press the button the way a person does and check a file lands.
const fs = await import('node:fs');
const dl = '/tmp/pixexls-dl';
fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl, { recursive: true });
const cdp = await page.createCDPSession();
await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
const clickPt = await page.evaluate(() => {
  const b = document.getElementById('mtl-gif');
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, onTop: !!el && (el === b || b.contains(el)) };
});
check('the GIF button is on top where it is drawn', clickPt.onTop, JSON.stringify(clickPt));
await page.mouse.click(clickPt.x, clickPt.y);
await new Promise(r => setTimeout(r, 4000));
// Headless Chrome saves a blob download under a bare name, so the file name proves nothing here;
// the app's own confirmation and the engine result are what get checked.
const files = fs.existsSync(dl) ? fs.readdirSync(dl) : [];
const toastText = await page.evaluate(() => {
  const el = document.getElementById('toast');
  return el ? el.textContent.trim() : '';
});
check('pressing it confirms the GIF export to the user',
  /GIF/.test(toastText) || files.length > 0, `toast="${toastText}" files=${files.join(',') || 'none'}`);

const gif = await page.evaluate(async () => {
  const { exportFramesGif } = await import(new URL('js/engines/gif-engine.js', document.baseURI).href);
  const r = await exportFramesGif(window.__pixexls.store, { scale: 0.5 });
  return { ok: r.ok, bytes: r.bytes || (r.blob && r.blob.size), reason: r.reason || '' };
});
check('a GIF export runs on the phone viewport', gif.ok === true && gif.bytes > 0, JSON.stringify(gif));
const gifSize = await page.evaluate(async () => {
  const { exportFramesGif } = await import(new URL('js/engines/gif-engine.js', document.baseURI).href);
  const r = await exportFramesGif(window.__pixexls.store, {});
  return { ok: r.ok, w: r.width, h: r.height, docW: window.__pixexls.store.doc.width, docH: window.__pixexls.store.doc.height };
});
check('the GIF comes out at the document size by default',
  gifSize.ok && gifSize.w === gifSize.docW && gifSize.h === gifSize.docH, JSON.stringify(gifSize));
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
