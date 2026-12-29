// Roughness and metal are real material controls: they must move the pixels, and they must land
// in the exported .glb as pbrMetallicRoughness values.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile220-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1400, height: 950 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);
await page.evaluate(() => { window.__pixexls.ui.openSheet('scene3d'); });
await wait(500);

const sliders = await page.evaluate(() => ({
  rough: !!document.querySelector('#sd-rough'),
  metal: !!document.querySelector('#sd-metal'),
  roughVal: document.querySelector('#sd-rough-val')?.textContent || '',
  metalVal: document.querySelector('#sd-metal-val')?.textContent || ''
}));
check('سلايدر «خشونة السطح» موجود', sliders.rough === true, sliders.roughVal);
check('سلايدر «معدن» موجود', sliders.metal === true, sliders.metalVal);

const shot = await page.evaluate(async () => {
  const eng = await import(new URL('js/engines/webgl3d-engine.js', document.baseURI).href);
  const render = (opts) => {
    const cv = document.createElement('canvas');
    cv.width = 300; cv.height = 300;
    const r = eng.createRenderer(cv);
    if (!r) return null;
    r.setMesh('sphere');
    r.render({ rotX: 0.2, rotY: 0.5, zoom: 2.6, color: '#7c5cff', env: 0.6, ...opts });
    const gl = r.gl;
    const buf = new Uint8Array(300 * 300 * 4);
    gl.readPixels(0, 0, 300, 300, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    // brightest pixel on the object + average colour of the object
    let maxLum = 0, n = 0, rs = 0, gs = 0, bs = 0, brightCount = 0;
    for (let i = 0; i < buf.length; i += 4) {
      if (buf[i + 3] < 200) continue;
      const lum = 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2];
      if (lum > maxLum) maxLum = lum;
      if (lum > 170) brightCount++;
      n++; rs += buf[i]; gs += buf[i + 1]; bs += buf[i + 2];
    }
    return { maxLum, n, brightCount, r: rs / n, g: gs / n, b: bs / n };
  };
  return {
    smooth: render({ roughness: 0, metalness: 0 }),
    matte: render({ roughness: 1, metalness: 0 }),
    metal: render({ roughness: 0.25, metalness: 1 })
  };
});
check('الرسم شغال في التلاتة', !!shot.smooth && shot.smooth.n > 5000, `${shot.smooth?.n} بكسل`);
check('الخشونة بتوسّع اللمعة وتخفّض قمتها', shot.smooth.maxLum - shot.matte.maxLum > 15, `أقصى لمعة: ناعم ${Math.round(shot.smooth.maxLum)} → خشن ${Math.round(shot.matte.maxLum)}`);
check('السطح الناعم عنده بكسل لامع أكتر', shot.smooth.brightCount > shot.matte.brightCount, `لامع ${shot.smooth.brightCount} بكسل → خشن ${shot.matte.brightCount}`);
const ratio = (s) => s.b / Math.max(1, s.r);
check('المعدن بياخد لون الخامة في الانعكاس (أزرق أكتر)', ratio(shot.metal) > ratio(shot.smooth) * 1.05, `أزرق/أحمر: بلاستيك ${ratio(shot.smooth).toFixed(2)} → معدن ${ratio(shot.metal).toFixed(2)}`);
check('المعدن بيغمّق اللون المنتشر', shot.metal.maxLum < shot.smooth.maxLum + 5 && shot.metal.r < shot.smooth.r, `أحمر: ${Math.round(shot.smooth.r)} → ${Math.round(shot.metal.r)}`);

// The slider moves the state, and the export carries it.
const glb = await page.evaluate(async () => {
  const set = (id, v) => { const el = document.querySelector(`#${id}`); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  set('sd-rough', 80);
  set('sd-metal', 100);
  await new Promise((r) => setTimeout(r, 150));
  const labels = { rough: document.querySelector('#sd-rough-val')?.textContent, metal: document.querySelector('#sd-metal-val')?.textContent };
  window.__dl = null;
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__dl = this.href; return; } return orig.call(this); };
  document.querySelector('[data-mesh="sphere"]').click();
  await new Promise((r) => setTimeout(r, 200));
  document.querySelector('#sd-glb').click();
  await new Promise((r) => setTimeout(r, 700));
  if (!window.__dl) return { labels, ok: false };
  const buf = new Uint8Array(await (await fetch(window.__dl)).arrayBuffer());
  const dv = new DataView(buf.buffer);
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jsonLen)));
  const pbr = json.materials?.[0]?.pbrMetallicRoughness || {};
  return { labels, ok: true, rough: pbr.roughnessFactor, metal: pbr.metallicFactor };
});
check('السلايدرين بيغيّروا النسبة المكتوبة', glb.labels?.rough === '80%' && glb.labels?.metal === '100%', `${glb.labels?.rough} · ${glb.labels?.metal}`);
check('الـGLB بيطلع خشونة ومعدن صح (0.8 و1.0)', glb.ok && Math.abs(glb.rough - 0.8) < 0.001 && Math.abs(glb.metal - 1) < 0.001, `roughness ${glb.rough} · metallic ${glb.metal}`);

await page.evaluate(() => { const el = document.querySelector('#sd-rough'); el.value = '10'; el.dispatchEvent(new Event('input', { bubbles: true })); const m = document.querySelector('#sd-metal'); m.value = '90'; m.dispatchEvent(new Event('input', { bubbles: true })); });
await wait(400);
await page.evaluate(() => { document.querySelector('#sd-rough')?.scrollIntoView({ block: 'center' }); });
await wait(300);
await page.screenshot({ path: '/downloads/material-220.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
