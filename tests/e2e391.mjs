// 3D: is it real, and does it work on the published site? The engine exists (webgl3d-engine.js draws
// with raw WebGL, no library, no CDN). This measures it instead of assuming: a WebGL context that
// actually renders shaded pixels, a pose that changes with time, and the panel's own button that puts
// the view into the design as a layer.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-gl=swiftshader'],
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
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

// 1. The engine, measured on its own: does a WebGL context exist, does it draw, does time move it?
const engine = await page.evaluate(async () => {
  const E = await import(new URL('js/engines/webgl3d-engine.js', location.href).href);
  const cv = document.createElement('canvas');
  cv.width = 240; cv.height = 240;
  const gl = cv.getContext('webgl') || cv.getContext('experimental-webgl');
  if (!gl) return { gl: false };
  let renderer = null;
  try {
    renderer = E.createRenderer(cv);
    // The mesh is set on the renderer, not passed to the constructor: without this the buffers are
    // empty and the canvas stays blank (which is exactly what the first run of this test showed).
    if (renderer && typeof renderer.setMesh === 'function') renderer.setMesh('torus');
  } catch (e) { return { gl: true, error: String(e).slice(0, 120) }; }
  const shot = () => {
    const px = new Uint8Array(cv.width * cv.height * 4);
    gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let ink = 0, sum = 0;
    for (let i = 0; i < px.length; i += 4) {
      const v = px[i] + px[i + 1] + px[i + 2];
      if (px[i + 3] > 8 && v > 24) ink += 1;
      sum += v;
    }
    return { ink, sum };
  };
  const t0 = performance.now();
  if (renderer && typeof renderer.render === 'function') renderer.render({ rotX: 0.4, rotY: 0.2, zoom: 1 });
  const first = shot();
  if (renderer && typeof renderer.render === 'function') renderer.render({ rotX: 0.4, rotY: 1.9, zoom: 1 });
  const second = shot();
  return { gl: true, ms: Math.round(performance.now() - t0), first, second, moved: first.sum !== second.sum, meshes: Object.keys(E.MESHES || {}) };
});

check('WebGL is available in this browser', engine.gl === true, engine.error || '');
check('the 3D engine renders shaded pixels', engine.first && engine.first.ink > 500, engine.first ? `${engine.first.ink} lit pixels` : 'no render');
check('changing the pose changes the picture', engine.moved === true, engine.first && engine.second ? `sum ${engine.first.sum} → ${engine.second.sum}` : '');
check('it has more than one mesh', Array.isArray(engine.meshes) && engine.meshes.length >= 3, (engine.meshes || []).join(', '));

// 2. The panel: open it, add the 3D view to the design as a layer.
const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('scene3d');
  for (let i = 0; i < 60; i++) {
    const b = document.getElementById('sheet-body');
    if (b && b.querySelector('button')) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const body = document.getElementById('sheet-body');
  const buttons = body ? [...body.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean) : [];
  const canvases = body ? [...body.querySelectorAll('canvas')].length : 0;
  const before = window.__pixexls.store.doc.layers.length;
  const add = body ? document.getElementById('sd-add') : null;
  if (add) { add.click(); await new Promise((r) => setTimeout(r, 1200)); }
  return { buttons: buttons.slice(0, 6), canvases, added: window.__pixexls.store.doc.layers.length - before, title: (document.getElementById('sheet-title') || {}).textContent || '' };
});
check('the 3D panel opens with a canvas and buttons', panel.canvases >= 1 && panel.buttons.length >= 1, `${panel.title.trim()} · ${panel.canvases} canvas · ${panel.buttons.join(' | ').slice(0, 70)}`);
check('one press puts the 3D view into the design', panel.added >= 1, `${panel.added} layer added`);

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 140));

await browser.close();
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
