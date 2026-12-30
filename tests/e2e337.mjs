// Audio on the phone timeline: attach a real WAV through the file input and see the track appear,
// then remove it.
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
const dismiss = await page.evaluate(() => {
  const b = [...document.querySelectorAll('#first-run button')].find((x) => /متشوفهاش|don't show|never/i.test(x.textContent));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
if (dismiss) { await page.mouse.click(dismiss.x, dismiss.y); await new Promise(r => setTimeout(r, 600)); }
const tab = await page.evaluate(() => {
  const b = document.querySelector('[data-mtab="timeline"]');
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
await page.mouse.click(tab.x, tab.y);
await new Promise(r => setTimeout(r, 700));

const btn = await page.evaluate(() => {
  const b = document.getElementById('mtl-audio');
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { exists: true, onTop: !!el && (el === b || b.contains(el)), text: b.textContent.trim() };
});
check('there is an audio button on the phone timeline', !!btn && btn.onTop, JSON.stringify(btn));

const input = await page.$('#mtl-audio-file');
check('the hidden file input exists for it', !!input, input ? 'found' : 'missing');
if (input) {
  await input.uploadFile('/tmp/tone.wav');
  await new Promise(r => setTimeout(r, 1500));
}
const after = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const tracks = s.audioTracks();
  const list = document.getElementById('mtl-audio-list');
  return { count: tracks.length, name: tracks[0] && tracks[0].name, dur: tracks[0] && tracks[0].duration, listText: list ? list.textContent.trim() : '' };
});
check('the WAV became a real audio track', after.count === 1 && /tone\.wav/.test(after.name || ''), JSON.stringify(after));
check('its duration was decoded', (after.dur || 0) > 200, JSON.stringify({ dur: after.dur }));
check('the track is listed on screen', /tone\.wav/.test(after.listText), after.listText);

// The waveform must actually be drawn, not an empty box: count painted pixels.
const wave = await page.evaluate(async () => {
  const cv = document.querySelector('[data-mwave]');
  if (!cv) return { missing: true };
  for (let i = 0; i < 40; i++) {
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let p = 3; p < d.length; p += 4) if (d[p] > 8) n++;
    if (n > 50) return { painted: n, w: cv.width, h: cv.height };
    await new Promise((r) => setTimeout(r, 150));
  }
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0;
  for (let p = 3; p < d.length; p += 4) if (d[p] > 8) n++;
  return { painted: n, w: cv.width, h: cv.height };
});
check('the waveform is actually drawn on the phone', !wave.missing && wave.painted > 50, JSON.stringify(wave));

const del = await page.evaluate(() => {
  const b = document.querySelector('[data-adel]');
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
if (del) { await page.mouse.click(del.x, del.y); await new Promise(r => setTimeout(r, 800)); }
const cleared = await page.evaluate(() => ({ count: window.__pixexls.store.audioTracks().length }));
check('the × removes the track', cleared.count === 0, JSON.stringify(cleared));
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
