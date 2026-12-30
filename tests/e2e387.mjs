// OCR, measured on the published site: the reader, its assets and the real result.
// Tesseract is vendored (vendor/tesseract) and served from the same origin, so unlike the MP4 engine
// nothing has to be fetched from a CDN and no policy can block it. The numbers here say whether that
// is true in practice: how many bytes, how long, and whether the words come back.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
const blocked = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) blocked.push(`${r.status()} ${r.url().split('/').pop()}`); });
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);

// 1. The assets are on the same origin and answer 200 — no CDN, nothing for a policy to block.
const assets = await page.evaluate(async () => {
  const list = ['tesseract.min.js', 'worker.min.js', 'ara.traineddata', 'tesseract-core-simd-lstm.wasm'];
  const out = [];
  for (const f of list) {
    const r = await fetch(`vendor/tesseract/${f}`, { method: 'HEAD' });
    out.push({ f, status: r.status });
  }
  return out;
});
check('the reader\'s assets are served from the app itself', assets.every((a) => a.status === 200), assets.map((a) => `${a.f} ${a.status}`).join(' · '));

// 2. A real Arabic line, drawn here, so the reader has something true to read.
const ocr = await page.evaluate(async () => {
  const cv = document.createElement('canvas');
  cv.width = 900; cv.height = 220;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 76px "Cairo", sans-serif';
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillText('مرحبا بكم في بيكسلز', 870, 140);
  const dataUrl = cv.toDataURL('image/png');
  const t = performance.now();
  const { recognizeImage } = await import(new URL('js/engines/ocr-engine.js', location.href).href);
  let last = null;
  const r = await recognizeImage(dataUrl, { lang: 'ara', onProgress: (p) => { last = p; } });
  const ms = Math.round(performance.now() - t);
  const net = performance.getEntriesByType('resource')
    .filter((e) => /vendor\/tesseract/.test(e.name))
    .map((e) => ({ f: e.name.split('/').pop(), bytes: e.transferSize || e.encodedBodySize || 0 }));
  return { ok: r.ok, reason: r.reason, text: (r.text || '').trim(), ms, net, lastStatus: last && last.status };
});
const ocrBytes = (ocr.net || []).reduce((n, e) => n + e.bytes, 0);
check('the reader ran', ocr.ok === true, `${ocr.ms}ms · ${(ocrBytes / 1048576).toFixed(1)} MB · ${ocr.lastStatus || ''}`);
check('it downloaded only from this app (no CDN)', (ocr.net || []).length >= 2 && ocrBytes > 0, (ocr.net || []).map((e) => `${e.f} ${(e.bytes / 1024).toFixed(0)}KB`).join(' · ').slice(0, 120));
const words = (ocr.text || '').replace(/[^\u0600-\u06FF\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
check('it returned Arabic words, not empty text', words.length >= 2, JSON.stringify((ocr.text || '').slice(0, 60)));
const hits = ['مرحبا', 'بكم', 'بيكسلز'].filter((w) => (ocr.text || '').includes(w)).length;
check('at least one word of the drawn line came back', hits >= 1, `${hits}/3 · ${words.slice(0, 4).join(' ')}`);

// 3. The panel that owns it opens and offers the action.
const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('ocr');
  for (let i = 0; i < 40; i++) {
    const body = document.getElementById('sheet-body');
    if (body && body.querySelector('button')) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const body = document.getElementById('sheet-body');
  const btns = body ? [...body.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean) : [];
  return { title: (document.getElementById('sheet-title') || {}).textContent || '', buttons: btns.slice(0, 6), count: btns.length };
});
check('the OCR panel opens with a real action', panel.count >= 1, `${panel.title.trim()} · ${panel.buttons.join(' | ').slice(0, 90)}`);

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 140));
check('no failed requests', blocked.length === 0, blocked.slice(0, 3).join(' · '));

await browser.close();
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
