// Normal map: a bump image must actually tilt the shading (pixels change, highlight moves),
// the strength slider must matter, and the map must travel inside the exported .glb.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile221-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1400, height: 950 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);
await page.evaluate(() => { window.__pixexls.ui.openSheet('scene3d'); });
await wait(500);

const ui = await page.evaluate(() => ({
  btn: !!document.querySelector('#sd-normal'),
  file: !!document.querySelector('#sd-norm-file'),
  slider: !!document.querySelector('#sd-nmap'),
  sliderVal: document.querySelector('#sd-nmap-val')?.textContent || ''
}));
check('زرار «خريطة نتوءات» موجود', ui.btn === true);
check('سلايدر «قوة النتوءات» موجود', ui.slider === true, ui.sliderVal);

const pixels = await page.evaluate(async () => {
  const eng = await import(new URL('js/engines/webgl3d-engine.js', document.baseURI).href);
  // A checkerboard normal map: bumps and pits, which a flat surface cannot produce.
  const nm = document.createElement('canvas');
  nm.width = 64; nm.height = 64;
  const c = nm.getContext('2d');
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const up = (x + y) % 2 === 0;
      // (128,128,255) is "no tilt"; tilt X left/right and Y up/down in a checker.
      c.fillStyle = up ? 'rgb(200,128,255)' : 'rgb(56,128,255)';
      c.fillRect(x * 8, y * 8, 8, 8);
    }
  }
  const render = (useMap, scale) => {
    const cv = document.createElement('canvas');
    cv.width = 320; cv.height = 320;
    const r = eng.createRenderer(cv);
    if (!r) return null;
    r.setMesh('sphere');
    if (useMap) r.setNormalMap(nm);
    r.render({ rotX: 0.2, rotY: 0.5, zoom: 2.6, color: '#cccccc', env: 0.3, roughness: 0.4, normalScale: scale });
    const gl = r.gl;
    const buf = new Uint8Array(320 * 320 * 4);
    gl.readPixels(0, 0, 320, 320, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return Array.from(buf);
  };
  const flat = render(false, 1);
  const bumpy = render(true, 1);
  const strong = render(true, 3);
  if (!flat || !bumpy || !strong) return null;
  const diff = (a, b) => {
    let n = 0, sum = 0, max = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i + 3] < 200) continue;
      const la = 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2];
      const lb = 0.2126 * b[i] + 0.7152 * b[i + 1] + 0.0722 * b[i + 2];
      const d = Math.abs(la - lb);
      n++; sum += d; if (d > max) max = d;
    }
    return { n, mean: sum / n, max };
  };
  return { flatVsBumpy: diff(flat, bumpy), bumpyVsStrong: diff(bumpy, strong) };
});
check('الرسم شغال', !!pixels && pixels.flatVsBumpy.n > 5000, `${pixels?.flatVsBumpy?.n} بكسل`);
check('خريطة النتوءات بتغيّر التظليل فعلًا', pixels.flatVsBumpy.mean > 2 && pixels.flatVsBumpy.max > 30, `متوسط الفرق ${pixels?.flatVsBumpy?.mean.toFixed(1)} · أقصى ${Math.round(pixels?.flatVsBumpy?.max)}`);
check('زيادة القوة بتزوّد الأثر', pixels.bumpyVsStrong.mean > 1.5, `متوسط الفرق ${pixels?.bumpyVsStrong?.mean.toFixed(1)}`);

// Real file through the real input, then export.
const glb = await page.evaluate(async () => {
  // A PNG written in-page and handed to the input as a File.
  const nm = document.createElement('canvas');
  nm.width = 32; nm.height = 32;
  const c = nm.getContext('2d');
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = (x + y) % 2 ? 'rgb(200,128,255)' : 'rgb(56,128,255)'; c.fillRect(x * 8, y * 8, 8, 8); }
  const blob = await new Promise((r) => nm.toBlob(r, 'image/png'));
  const file = new File([blob], 'bumps.png', { type: 'image/png' });
  const input = document.querySelector('#sd-norm-file');
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 600));
  const nameLine = document.querySelector('#sd-norm-name')?.textContent || '';
  const clearShown = !document.querySelector('#sd-norm-clear')?.hidden;
  const slider = document.querySelector('#sd-nmap');
  slider.value = '200';
  slider.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 200));

  window.__dl = null;
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__dl = this.href; return; } return orig.call(this); };
  document.querySelector('[data-mesh="cube"]').click();
  await new Promise((r) => setTimeout(r, 200));
  document.querySelector('#sd-glb').click();
  await new Promise((r) => setTimeout(r, 900));
  if (!window.__dl) return { nameLine, clearShown, ok: false };
  const buf = new Uint8Array(await (await fetch(window.__dl)).arrayBuffer());
  const dv = new DataView(buf.buffer);
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jsonLen)));
  const nt = json.materials?.[0]?.normalTexture;
  return {
    nameLine, clearShown, ok: true,
    images: (json.images || []).length,
    textures: (json.textures || []).length,
    normalIndex: nt?.index,
    scale: nt?.scale,
    mime: json.images?.map((i) => i.mimeType)
  };
});
check('اختيار صورة نتوءات من الفايل بيشتغل', /bumps\.png/.test(glb.nameLine) && glb.clearShown === true, glb.nameLine.slice(0, 60));
check('الـGLB فيه normalTexture مربوط بصورة PNG', glb.ok && glb.normalIndex === 0 && glb.textures >= 1 && glb.images >= 1 && glb.mime.includes('image/png'), `textures ${glb.textures} · images ${glb.images} · index ${glb.normalIndex}`);
check('قوة النتوءات بتتكتب في الـGLB (2.0)', glb.ok && Math.abs(glb.scale - 2) < 0.001, `scale ${glb.scale}`);

await page.evaluate(() => { const el = document.querySelector('#sd-nmap'); el.value = '250'; el.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-mesh="sphere"]').click(); document.querySelector('#sd-nmap')?.scrollIntoView({ block: 'center' }); });
await wait(500);
await page.screenshot({ path: '/downloads/normal-map-221.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
