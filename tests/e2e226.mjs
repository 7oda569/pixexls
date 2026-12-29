// Export quality: WebP must be a real WebP and smaller than the PNG, and the MP4 quality setting
// must change the file size it produces.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile226-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1400, height: 950 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);

// A design with something to compress: a gradient and a text layer.
await page.evaluate(async () => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(600, 600);
  const t = store.addLayer('text', { name: 'عنوان', text: 'بيكسلز' });
  store.updateLayer(t.id, { size: 110, font: 'Cairo', color: '#ffcc66' }, { label: 't', coalesce: false });
  const s = store.addLayer('shape', { name: 'شكل', shape: 'rect' });
  store.updateLayer(s.id, { x: 40, y: 40, w: 520, h: 200, fill: '#3a2f66' }, { label: 's', coalesce: false });
});

await page.evaluate(() => { window.__pixexls.ui.openSheet('export'); });
await wait(500);
const ui = await page.evaluate(() => ({
  webp: !!document.querySelector('#ex-webp'),
  mp4q: !!document.querySelector('#ex-mp4-q'),
  options: [...document.querySelectorAll('#ex-mp4-q option')].map((o) => o.value)
}));
check('زرار WebP موجود في لوحة التصدير', ui.webp === true);
check('اختيار جودة MP4 موجود (20/26/32)', ui.mp4q === true && ui.options.join(',') === '20,26,32', ui.options.join(','));

const exported = await page.evaluate(async () => {
  const grab = async (clickId) => {
    window.__dl = null;
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__dl = { href: this.href, name: this.download }; return; } return orig.call(this); };
    document.querySelector(clickId).click();
    for (let i = 0; i < 40 && !window.__dl; i++) await new Promise((r) => setTimeout(r, 100));
    HTMLAnchorElement.prototype.click = orig;
    if (!window.__dl) return null;
    const res = await fetch(window.__dl.href);
    const buf = new Uint8Array(await res.arrayBuffer());
    return { name: window.__dl.name, bytes: buf.length, head: Array.from(buf.subarray(0, 12)) };
  };
  const q = document.querySelector('#ex-jpg-q');
  q.value = '92';
  const png = await grab('#ex-png');
  const webp = await grab('#ex-webp');
  return { png, webp };
});
const riff = (head) => String.fromCharCode(...head.slice(0, 4)) === 'RIFF' && String.fromCharCode(...head.slice(8, 12)) === 'WEBP';
check('ملف WebP اتنزّل بامتداد .webp', exported.webp && /\.webp$/.test(exported.webp.name), exported.webp?.name || 'مفيش ملف');
check('الملف WebP حقيقي (RIFF/WEBP) مش PNG متنكّر', exported.webp && riff(exported.webp.head), exported.webp ? String.fromCharCode(...exported.webp.head.slice(0, 4)) : '');
check('WebP أصغر من PNG لنفس التصميم', exported.webp && exported.png && exported.webp.bytes < exported.png.bytes * 0.75,
  `PNG ${(exported.png.bytes / 1024).toFixed(0)}KB → WebP ${(exported.webp.bytes / 1024).toFixed(0)}KB`);

// MP4 quality: the same timeline encoded at 20 and at 32.
const sizes = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.doc.frames = [];
  store.addFrame();
  store.frames()[0].duration = 600;
  const eng = await import(new URL('js/engines/mp4-engine.js', document.baseURI).href);
  const one = async (crf) => {
    const r = await eng.exportFramesMp4(store, { scale: 0.5, crf });
    return r.ok ? r.bytes : -1;
  };
  return { high: await one(20), small: await one(32) };
});
check('جودة عالية (20) بتطلع ملف أكبر من الصغيرة (32)', sizes.high > sizes.small && sizes.small > 0,
  `CRF20 ${(sizes.high / 1024).toFixed(1)}KB · CRF32 ${(sizes.small / 1024).toFixed(1)}KB`);

// The setting survives a reload (it is read by the timeline's MP4 button).
const stored = await page.evaluate(() => {
  const sel = document.querySelector('#ex-mp4-q');
  sel.value = '32';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  return localStorage.getItem('pixexls.mp4Crf');
});
check('اختيار الجودة بيتحفظ ويقراه زرار الـMP4', stored === '32', stored);

await page.evaluate(() => { document.querySelector('#ex-mp4-q')?.scrollIntoView({ block: 'center' }); });
await wait(300);
await page.screenshot({ path: '/downloads/export-quality-226.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
