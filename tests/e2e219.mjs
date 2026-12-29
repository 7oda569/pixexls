// Environment reflection: the mesh must pick up a sky above and darkness below along the
// reflected ray, and the slider must move it. Checked on real canvas pixels, not on uniforms.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile219-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1400, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);

await page.evaluate(() => { window.__pixexls.ui.openSheet('scene3d'); });
await wait(500);
const hasSlider = await page.evaluate(() => !!document.querySelector('#sd-env'));
check('في اللوحة سلايدر «انعكاس البيئة»', hasSlider === true);

// Render the same sphere at env 0 and env 1 and compare the pixels.
const pixels = await page.evaluate(async () => {
  const eng = await import(new URL('js/engines/webgl3d-engine.js', document.baseURI).href);
  const shot = (env) => {
    const cv = document.createElement('canvas');
    cv.width = 320; cv.height = 320;
    const r = eng.createRenderer(cv);
    if (!r) return null;
    r.setMesh('sphere');
    r.render({ rotX: 0.25, rotY: 0.5, zoom: 2.6, color: '#7c5cff', env });
    // A canvas that already gave out a WebGL context cannot also give 2d, so read the pixels
    // straight from the GL buffer (row 0 is the bottom row).
    const gl = r.gl;
    const buf = new Uint8Array(320 * 320 * 4);
    gl.readPixels(0, 0, 320, 320, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return Array.from(buf);
  };
  const a = shot(0);
  const b = shot(1);
  if (!a || !b) return null;
  // Only pixels the sphere covers (alpha > 200) count.
  let n = 0, lumA = 0, lumB = 0, topA = 0, topB = 0, botA = 0, botB = 0, topN = 0, botN = 0, maxDiff = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] < 200) continue;
    const la = 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2];
    const lb = 0.2126 * b[i] + 0.7152 * b[i + 1] + 0.0722 * b[i + 2];
    n++; lumA += la; lumB += lb;
    maxDiff = Math.max(maxDiff, Math.abs(la - lb));
    const y = Math.floor((i / 4) / 320); // GL row 0 = bottom
    if (y > 200) { topA += la; topB += lb; topN++; } else if (y < 120) { botA += la; botB += lb; botN++; }
  }
  return { n, lumA: lumA / n, lumB: lumB / n, topA: topA / topN, topB: topB / topN, botA: botA / botN, botB: botB / botN, maxDiff };
});
check('الرسم بـWebGL شغال في الاتنين', !!pixels && pixels.n > 5000, `${pixels?.n} بكسل على المجسم`);
check('الانعكاس بيفتح فرق حقيقي في البكسل', pixels && pixels.maxDiff > 25, `أكبر فرق ${Math.round(pixels?.maxDiff)} من ٢٥٥`);
check('الجزء العلوي بيفتح (سماء فوق)', pixels && pixels.topB - pixels.topA > 8, `${Math.round(pixels?.topA)} → ${Math.round(pixels?.topB)}`);
check('الجزء السفلي بيفضل غامق (أرض تحت)', pixels && Math.abs(pixels.botB - pixels.botA) < 25, `${Math.round(pixels?.botA)} → ${Math.round(pixels?.botB)}`);
check('الانعكاس أقوى فوق منه تحت', pixels && (pixels.topB - pixels.topA) > (pixels.botB - pixels.botA), `فوق +${Math.round(pixels?.topB - pixels?.topA)} · تحت +${Math.round(pixels?.botB - pixels?.botA)}`);

// The slider itself: drag it to 0 and to 100 through the real input, then read the note.
const slider = await page.evaluate(async () => {
  const el = document.querySelector('#sd-env');
  const set = (v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const label = () => document.querySelector('#sd-env-val')?.textContent || '';
  set(0);
  await new Promise((r) => setTimeout(r, 120));
  const zero = label();
  set(100);
  await new Promise((r) => setTimeout(r, 120));
  return { zero, full: label(), value: el.value };
});
check('السلايدر بيغيّر النسبة المكتوبة', slider.zero === '0%' && slider.full === '100%', `${slider.zero} → ${slider.full}`);

// The baked layer must keep the reflection: add to design at 100% and compare with 0%.
const baked = await page.evaluate(async () => {
  const eng = await import(new URL('js/engines/webgl3d-engine.js', document.baseURI).href);
  const state = { mesh: 'sphere', rotX: 0.25, rotY: 0.5, zoom: 2.6, color: '#7c5cff', transparent: true };
  const read = async (env) => {
    const url = eng.renderToDataUrl({ ...state, env }, 200, 200);
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const cv = document.createElement('canvas'); cv.width = 200; cv.height = 200;
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, 200, 200).data;
    let n = 0, sum = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; n++; sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; }
    return { n, lum: sum / n };
  };
  const off = await read(0);
  const on = await read(1);
  return { off, on };
});
check('الطبقة المصدّرة بتحفظ الانعكاس', baked.on.lum - baked.off.lum > 5, `من غير ${Math.round(baked.off.lum)} → بـ${Math.round(baked.on.lum)}`);

await page.evaluate(() => { const el = document.querySelector('#sd-env'); el.value = '100'; el.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-mesh="sphere"]')?.click(); });
await wait(500);
await page.screenshot({ path: '/downloads/env-reflect-219.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
