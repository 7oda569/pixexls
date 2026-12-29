// A key's size has to do something: two keys at 100% and 200% must grow the object on the canvas
// and in the exported MP4, measured as lit pixels and by decoding the video.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const FF = '/opt/instinct/media/bin/';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile224-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1400, height: 950 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);
await page.evaluate(() => { window.__pixexls.ui.openSheet('scene3d'); });
await wait(500);

const ui = await page.evaluate(() => ({
  slider: !!document.querySelector('#sd-keyscale'),
  label: document.querySelector('#sd-keyscale-val')?.textContent || ''
}));
check('سلايدر «مقاس المفتاح» موجود', ui.slider === true, ui.label);

const sizes = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(240, 240);
  const scene = {
    mesh: 'cube', color: '#ffaa00', env: 0.4, roughness: 0.3, metalness: 0, rotX: 0.3, rotY: 0.6, zoom: 2.6,
    textures: {},
    anim: {
      autoRotate: false, axis: 'y', speedDeg: 0, durationMs: 1000,
      keys: [
        { t: 0, rotX: 0.3, rotY: 0.6, zoom: 2.6, scale: 1 },
        { t: 1000, rotX: 0.3, rotY: 0.6, zoom: 2.6, scale: 2 }
      ]
    }
  };
  store.addScene3dLayer(scene, 'مقاس');
  const lit = (timeMs) => {
    const cv = document.createElement('canvas');
    cv.width = 240; cv.height = 240;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 240, 240);
    renderDocument(store.doc, ctx, { scale: 1, timeMs });
    const d = ctx.getImageData(0, 0, 240, 240).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 60) n++;
    return n;
  };
  return { at0: lit(0), at500: lit(500), at1000: lit(1000) };
});
check('المفتاح بمقاس ١٠٠٪ بمساحة أصغر من ٢٠٠٪', sizes.at1000 > sizes.at0 * 2.5,
  `١٠٠٪ ${sizes.at0} بكسل · ٢٠٠٪ ${sizes.at1000} بكسل`);
check('الوسط بين المفتاحين بين النتيجتين', sizes.at500 > sizes.at0 && sizes.at500 < sizes.at1000,
  `٠.٥ث ${sizes.at500} بكسل`);

// MP4: the object must grow between the first and the last decoded frame.
const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  store.doc.frames = [];
  store.addFrame();
  const f = store.frames();
  f[0].duration = 2000;
  const eng = await import(new URL('js/engines/mp4-engine.js', document.baseURI).href);
  const r = await eng.exportFramesMp4(store, { scale: 1 });
  if (!r.ok) return { ok: false, reason: r.reason, message: r.message };
  const buf = new Uint8Array(await r.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { ok: true, b64: btoa(bin), bytes: r.bytes, frames: r.frames };
});
check('تصدير MP4 نجح', out.ok === true, out.ok ? `${(out.bytes / 1024).toFixed(0)} KB · ${out.frames} إطار` : `${out.reason}`);

if (out.ok) {
  fs.writeFileSync('/tmp/e2e224.mp4', Buffer.from(out.b64, 'base64'));
  const dir = '/tmp/e2e224frames';
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  // Exact first frame and exact last frame — no fps resampling that would blur where they sit.
  execFileSync(FF + 'ffmpeg', ['-v', 'error', '-i', '/tmp/e2e224.mp4', '-frames:v', '1', `${dir}/first.png`]);
  execFileSync(FF + 'ffmpeg', ['-v', 'error', '-sseof', '-0.1', '-i', '/tmp/e2e224.mp4', '-frames:v', '1', `${dir}/last.png`]);
  const litOf = (file) => {
    const raw = execFileSync(FF + 'ffmpeg', ['-v', 'error', '-i', file, '-vf', 'format=gray', '-f', 'rawvideo', '-']);
    let n = 0;
    for (let i = 0; i < raw.length; i++) if (raw[i] > 30) n++;
    return n;
  };
  const first = litOf(`${dir}/first.png`);
  const last = litOf(`${dir}/last.png`);
  check('المجسم بيكبر جوه الفيديو نفسه', last > first * 2, `أول فريم ${first} بكسل → آخر فريم ${last} بكسل`);
}

await page.evaluate(() => { const el = document.querySelector('#sd-keyscale'); if (el) { el.value = '180'; el.dispatchEvent(new Event('input', { bubbles: true })); } document.querySelector('#sd-keyscale')?.scrollIntoView({ block: 'center' }); });
await wait(400);
await page.screenshot({ path: '/downloads/key-scale-224.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
