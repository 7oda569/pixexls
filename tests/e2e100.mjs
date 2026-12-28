import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9e E2E: a real image texture on the 3D mesh — UVs, sampling, and pixels.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile100-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// every built-in mesh has UVs that match its vertex count
const uvs = await page.evaluate(async () => {
  const E = await import(new URL('js/engines/webgl3d-engine.js', location.href).href);
  const out = {};
  for (const name of ['cube', 'sphere', 'torus']) {
    const g = E.MESHES[name]();
    out[name] = { verts: g.positions.length / 3, uvPairs: g.uvs ? g.uvs.length / 2 : 0, inRange: g.uvs ? g.uvs.every((v) => v >= 0 && v <= 1) : false };
  }
  return out;
});
check('المكعب والكرة والحلقة عندهم إحداثيات خامة', Object.values(uvs).every((m) => m.uvPairs === m.verts), JSON.stringify(uvs));
check('والإحداثيات في المدى ٠–١', Object.values(uvs).every((m) => m.inRange), '');

// apply a two-colour texture and prove the pixels changed and are split
const textured = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('scene3d');
  await new Promise((r) => setTimeout(r, 600));
  const cv = document.getElementById('sd-view');
  const gl = cv.getContext('webgl', { preserveDrawingBuffer: true });
  const sample = () => {
    const px = new Uint8Array(4 * cv.width * cv.height);
    gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // average colour of the drawn pixels (alpha > 10)
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] > 10) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
    }
    return n ? { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n), n } : null;
  };
  const before = sample();
  // a texture: left half red, right half blue
  const tex = document.createElement('canvas');
  tex.width = 64; tex.height = 64;
  const ctx = tex.getContext('2d');
  ctx.fillStyle = '#ff0000'; ctx.fillRect(0, 0, 32, 64);
  ctx.fillStyle = '#0000ff'; ctx.fillRect(32, 0, 32, 64);
  const blob = await new Promise((r) => tex.toBlob(r, 'image/png'));
  const file = new File([blob], 'split.png', { type: 'image/png' });
  const input = document.getElementById('sd-tex-file');
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 900));
  const after = sample();
  return { before, after, label: document.getElementById('sd-tex-name').textContent };
});
check('الخامة اتقرأت واتعرض اسمها', /split\.png/.test(textured.label), textured.label.slice(0, 40));
check('الصورة اتغيّرت بعد الخامة', !!textured.after && !!textured.before && (Math.abs(textured.after.b - textured.before.b) > 8 || Math.abs(textured.after.r - textured.before.r) > 8), `${JSON.stringify(textured.before)} → ${JSON.stringify(textured.after)}`);
check('اللون المتوسط بقى بين الأحمر والأزرق (خامة نصفين)', !!textured.after && textured.after.b > 20 && textured.after.r > 20, JSON.stringify(textured.after));

// removing the texture returns to the plain colour
const cleared = await page.evaluate(async () => {
  document.getElementById('sd-tex-clear').click();
  await new Promise((r) => setTimeout(r, 500));
  const cv = document.getElementById('sd-view');
  const gl = cv.getContext('webgl', { preserveDrawingBuffer: true });
  const px = new Uint8Array(4 * cv.width * cv.height);
  gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 10) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
  return { r: n ? Math.round(r / n) : 0, g: n ? Math.round(g / n) : 0, b: n ? Math.round(b / n) : 0, label: document.getElementById('sd-tex-name').textContent };
});
const near = (a, b) => Math.abs(a - b) <= 12;
check('شيل الخامة بيرجّع اللون العادي', near(cleared.r, textured.before.r) && near(cleared.b, textured.before.b), `${JSON.stringify(textured.before)} → ${JSON.stringify(cleared)}`);

// the textured render bakes into the design like everything else
const added = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  document.getElementById('sd-add').click();
  await new Promise((r) => setTimeout(r, 800));
  return { before, after: store.doc.layers.length };
});
check('الرسم بالخامة بيتحوّل لطبقة في التصميم', added.after === added.before + 1, `${added.before} → ${added.after}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/1050-texture.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
