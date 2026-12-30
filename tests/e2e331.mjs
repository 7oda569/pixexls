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

// Open the timeline tab with a real tap.
const tab = await page.evaluate(() => {
  const b = document.querySelector('[data-mtab="timeline"]');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height };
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
const gif = await page.evaluate(async () => {
  const { exportFramesGif } = await import('/js/engines/gif-engine.js');
  const r = await exportFramesGif(window.__pixexls.store, { scale: 0.5 });
  return { ok: r.ok, bytes: r.bytes || (r.blob && r.blob.size), reason: r.reason || '' };
});
check('a GIF export runs on the phone viewport', gif.ok === true && gif.bytes > 0, JSON.stringify(gif));
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
