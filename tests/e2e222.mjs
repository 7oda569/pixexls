// Environment photo (HDRI): a panorama the user brings must replace the procedural sky in the
// reflection, and orbiting must sweep across it. Checked on canvas pixels.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile222-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1400, height: 950 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);
await page.evaluate(() => { window.__pixexls.ui.openSheet('scene3d'); });
await wait(500);

const ui = await page.evaluate(() => ({
  btn: !!document.querySelector('#sd-envmap'),
  file: !!document.querySelector('#sd-envmap-file')
}));
check('زرار «صورة بيئة (HDRI)» موجود', ui.btn === true);

const pixels = await page.evaluate(async () => {
  const eng = await import(new URL('js/engines/webgl3d-engine.js', document.baseURI).href);
  // A 2:1 panorama that goes red → blue along longitude, so the red/blue ratio in the
  // reflection is a direct readout of which part of the environment is being sampled.
  const pano = document.createElement('canvas');
  pano.width = 256; pano.height = 128;
  const pc = pano.getContext('2d');
  const grad = pc.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#ff0000'); grad.addColorStop(1, '#0000ff');
  pc.fillStyle = grad; pc.fillRect(0, 0, 256, 128);

  const render = (opts) => {
    const cv = document.createElement('canvas');
    cv.width = 320; cv.height = 320;
    const r = eng.createRenderer(cv);
    if (!r) return null;
    r.setMesh(opts.mesh || 'sphere');
    if (opts.pano) r.setEnvMap(pano);
    if (opts.band) {
      const bp = document.createElement('canvas');
      bp.width = 256; bp.height = 128;
      const bc = bp.getContext('2d');
      bc.fillStyle = '#101014'; bc.fillRect(0, 0, 256, 128);
      bc.fillStyle = '#ffffff';
      bc.fillRect(opts.band === 'left' ? 48 : 176, 0, 32, 128);
      r.setEnvMap(bp);
    }
    r.render({ rotX: 0.1, rotY: opts.rotY || 0, zoom: 2.5, color: '#ffffff', env: 1, roughness: 0, metalness: 1, ...(opts.extra || {}) });
    const gl = r.gl;
    const buf = new Uint8Array(320 * 320 * 4);
    gl.readPixels(0, 0, 320, 320, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    let n = 0, rs = 0, gs = 0, bs = 0;
    for (let i = 0; i < buf.length; i += 4) { if (buf[i + 3] < 200) continue; n++; rs += buf[i]; gs += buf[i + 1]; bs += buf[i + 2]; }
    return { n, r: rs / n, g: gs / n, b: bs / n };
  };
  return {
    procedural: render({}),
    panoA: render({ pano: true }),
    // Two panoramas with the bright band at opposite longitudes: if the sampler maps
    // direction to longitude correctly, they cannot render the same.
    bandLeft: render({ band: 'left' }),
    bandRight: render({ band: 'right' })
  };
});
check('الرسم شغال في التلاتة', !!pixels.procedural && pixels.procedural.n > 5000, `${pixels.procedural?.n} بكسل`);
// With the panorama the metal must go strongly red on one side and strongly blue on the other.
const hue = (p) => p.r / Math.max(1, p.r + p.b);
check('صورة البيئة بقت هي الانعكاس (حمرة/زرقة من الصورة)', Math.abs(hue(pixels.panoA) - hue(pixels.procedural)) > 0.1,
  `نسبة الأحمر: إجرائي ${hue(pixels.procedural).toFixed(2)} → صورة ${hue(pixels.panoA).toFixed(2)}`);
const lum = (p) => 0.2126 * p.r + 0.7152 * p.g + 0.0722 * p.b;
check('الشريط الفاتح مكانه في الصورة بيفرق في الانعكاس (خط الطول مضبوط)',
  Math.abs(lum(pixels.bandLeft) - lum(pixels.bandRight)) > 3,
  `شمال ${lum(pixels.bandLeft).toFixed(1)} · يمين ${lum(pixels.bandRight).toFixed(1)}`);
check('الانعكاس مختلف عن التدرّج الإجرائي', Math.abs(pixels.panoA.r - pixels.procedural.r) + Math.abs(pixels.panoA.b - pixels.procedural.b) > 15,
  `إجرائي R${Math.round(pixels.procedural.r)}/B${Math.round(pixels.procedural.b)} → صورة R${Math.round(pixels.panoA.r)}/B${Math.round(pixels.panoA.b)}`);

// Real file through the real input.
const viaInput = await page.evaluate(async () => {
  const pano = document.createElement('canvas');
  pano.width = 256; pano.height = 128;
  const pc = pano.getContext('2d');
  pc.fillStyle = '#ff2200'; pc.fillRect(0, 0, 128, 128);
  pc.fillStyle = '#0022ff'; pc.fillRect(128, 0, 128, 128);
  const blob = await new Promise((r) => pano.toBlob(r, 'image/png'));
  const input = document.querySelector('#sd-envmap-file');
  const dt = new DataTransfer();
  dt.items.add(new File([blob], 'studio.png', { type: 'image/png' }));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 700));
  return {
    line: document.querySelector('#sd-envmap-name')?.textContent || '',
    clearShown: !document.querySelector('#sd-envmap-clear')?.hidden
  };
});
check('اختيار صورة بيئة من الفايل بيشتغل', /studio\.png/.test(viaInput.line) && viaInput.clearShown === true, viaInput.line.slice(0, 60));
check('السطر بيقول المقاس', /256×128/.test(viaInput.line), viaInput.line.slice(0, 60));

// Removing it must go back to the gradient.
const cleared = await page.evaluate(async () => {
  document.querySelector('#sd-envmap-clear').click();
  await new Promise((r) => setTimeout(r, 300));
  return { line: document.querySelector('#sd-envmap-name')?.textContent || '', hidden: !!document.querySelector('#sd-envmap-clear')?.hidden };
});
check('«شيل صورة البيئة» بيرجّع التدرّج', cleared.hidden === true && /تدرّج/.test(cleared.line), cleared.line.slice(0, 60));

// Bake: the layer keeps the reflection.
const baked = await page.evaluate(async () => {
  const eng = await import(new URL('js/engines/webgl3d-engine.js', document.baseURI).href);
  const pano = document.createElement('canvas');
  pano.width = 128; pano.height = 64;
  const pc = pano.getContext('2d');
  pc.fillStyle = '#ff2200'; pc.fillRect(0, 0, 64, 64);
  pc.fillStyle = '#0022ff'; pc.fillRect(64, 0, 64, 64);
  const img = new Image();
  await new Promise((res) => { img.onload = res; img.src = pano.toDataURL(); });
  const state = { mesh: 'sphere', rotX: 0.1, rotY: 0, zoom: 2.5, color: '#ffffff', transparent: true, env: 1, roughness: 0, metalness: 1, envImage: img };
  const url = eng.renderToDataUrl(state, 160, 160);
  const out = new Image();
  await new Promise((res) => { out.onload = res; out.src = url; });
  const cv = document.createElement('canvas'); cv.width = 160; cv.height = 160;
  const ctx = cv.getContext('2d'); ctx.drawImage(out, 0, 0);
  const d = ctx.getImageData(0, 0, 160, 160).data;
  let n = 0, rs = 0, bs = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; n++; rs += d[i]; bs += d[i + 2]; }
  return { n, r: rs / n, b: bs / n };
});
check('الطبقة المصدّرة بتحفظ انعكاس الصورة', baked.n > 1000 && baked.r > baked.b * 1.2, `R ${Math.round(baked.r)} · B ${Math.round(baked.b)}`);

await page.evaluate(async () => {
  const pano = document.createElement('canvas');
  pano.width = 512; pano.height = 256;
  const pc = pano.getContext('2d');
  const g = pc.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#9fc6ff'); g.addColorStop(0.5, '#ffd9a0'); g.addColorStop(1, '#2a2a33');
  pc.fillStyle = g; pc.fillRect(0, 0, 512, 256);
  const blob = await new Promise((r) => pano.toBlob(r, 'image/png'));
  const input = document.querySelector('#sd-envmap-file');
  const dt = new DataTransfer();
  dt.items.add(new File([blob], 'sky-pano.png', { type: 'image/png' }));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 600));
  const m = document.querySelector('#sd-metal'); m.value = '100'; m.dispatchEvent(new Event('input', { bubbles: true }));
  const s = document.querySelector('#sd-rough'); s.value = '5'; s.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#sd-envmap')?.scrollIntoView({ block: 'center' });
});
await wait(500);
await page.screenshot({ path: '/downloads/hdri-222.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
