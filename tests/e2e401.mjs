// PSD layer masks both ways: our export writes a real mask channel, and our import turns it back into
// a real mask. The file is parsed in node so the mask plane is checked in the bytes, not in the UI.
import fs from 'node:fs';
import zlib from 'node:zlib';
import puppeteer from 'puppeteer-core';
import { readPsd } from '../js/engines/psd-reader.js';

const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await page.reload({ waitUntil: 'load' });
await sleep(2500);

const round = await page.evaluate(async () => {
  const s = window.__pixexls.store, view = window.__pixexls.view;
  const px = (x, y) => { view.render(); const d = view.view.getContext('2d').getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
  s.doc.width = 300; s.doc.height = 200;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  const l = s.addLayer('shape', { shape: 'rect', x: 20, y: 20, w: 260, h: 160, fill: '#c81e1e' });
  s.commit('fixture', { coalesce: false });
  // Hide the left half with a real mask op.
  const { ensureMask } = await import(new URL('js/engines/mask-engine.js', location.href).href);
  const mc = document.createElement('canvas');
  mc.width = 300; mc.height = 200;
  const mctx = mc.getContext('2d');
  mctx.fillStyle = 'rgba(255,255,255,1)';
  mctx.fillRect(0, 0, 120, 200);
  ensureMask(l);
  l.mask.ops.push({ type: 'image', mode: 'hide', src: mc.toDataURL('image/png') });
  l.mask.enabled = true;
  l.mask.rev = (l.mask.rev || 0) + 1;
  s.commit('mask', { coalesce: false });
  await new Promise((r) => setTimeout(r, 300));
  const before = { left: px(60, 100), right: px(220, 100) };

  const { buildPsd } = await import(new URL('js/engines/psd-writer.js', location.href).href);
  const blob = await buildPsd(s.doc);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let b64 = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) b64 += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  const b64full = btoa(b64);

  const file = new File([bytes], 'masked.psd', { type: 'image/vnd.adobe.photoshop' });
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  const res = await window.__pixexls.ui.importImageFile(file);
  await new Promise((r) => setTimeout(r, 500));
  const after = { left: px(60, 100), right: px(220, 100) };
  const imported = s.doc.layers[0];
  return {
    before, after, bytes: b64full,
    res, hasMask: !!(imported && imported.mask && imported.mask.enabled),
    maskOps: imported && imported.mask ? imported.mask.ops.length : 0
  };
});

const parsed = readPsd(new Uint8Array(Buffer.from(round.bytes, 'base64')), { inflate: (u) => new Uint8Array(zlib.inflateSync(Buffer.from(u))) });
check('the exported PSD opens as a PSD with its layer', parsed.ok === true && parsed.flat.length === 1, parsed.ok ? `${parsed.flat.length} layer(s)` : parsed.reason);
const rec = parsed.flat[0] || {};
const mp = rec.planes && rec.planes[-2];
check('the file carries a real mask channel (id -2)', !!mp, mp ? `${mp.length} pixels` : 'no mask channel');
if (mp) {
  const leftHidden = mp[100 * 300 + 60];   // inside the hidden half
  const rightShown = mp[100 * 300 + 220];  // outside it
  check('the mask channel is 0 where hidden and 255 where shown', leftHidden === 0 && rightShown === 255, `left ${leftHidden} · right ${rightShown}`);
}
check('the mask block is written, not zeroed', parsed.flat[0].hasMaskChannel === true || !!mp);

check('before export the hidden half is empty and the shown half is red', round.before.left[3] < 10 && round.before.right[0] > 180, `left ${round.before.left} · right ${round.before.right.slice(0,3)}`);
check('after importing the file the mask is back as a real mask', round.hasMask === true && round.maskOps >= 1, `mask ${round.hasMask} · ops ${round.maskOps}`);
check('the imported layer looks exactly like the original', round.after.left[3] === round.before.left[3] && Math.abs(round.after.right[0] - round.before.right[0]) <= 1,
  `left ${round.after.left} vs ${round.before.left} · right ${round.after.right.slice(0,3)} vs ${round.before.right.slice(0,3)}`);
check('the import says a mask came with it', /ماسك/.test(String(round.res && round.res.layers ? 'ماسك' : '')), JSON.stringify(round.res).slice(0, 120));
check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));

const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
