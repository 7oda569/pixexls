import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 8t E2E: GLB import — a real binary model file becomes a shaded 3D object.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile92-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// build a real GLB in the page: one triangle mesh, positions + indices, no normals
const built = await page.evaluate(async () => {
  const positions = new Float32Array([-1, -1, 0, 1, -1, 0, 0, 1, 0.4]);
  const indices = new Uint16Array([0, 1, 2]);
  const pad4 = (n) => (4 - (n % 4)) % 4;
  const posBytes = new Uint8Array(positions.buffer);
  const idxBytes = new Uint8Array(indices.buffer);
  const binLength = posBytes.length + idxBytes.length + pad4(posBytes.length + idxBytes.length);
  const json = {
    asset: { version: '2.0', generator: 'pixexls-test' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-1, -1, 0], max: [1, 1, 0.4] },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' }
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes.length },
      { buffer: 0, byteOffset: posBytes.length, byteLength: idxBytes.length }
    ],
    buffers: [{ byteLength: binLength }]
  };
  let jsonStr = JSON.stringify(json);
  while (jsonStr.length % 4 !== 0) jsonStr += ' ';
  const jsonBytes = new TextEncoder().encode(jsonStr);
  const total = 12 + 8 + jsonBytes.length + 8 + binLength;
  const out = new ArrayBuffer(total);
  const dv = new DataView(out);
  const u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jsonBytes.length, true); dv.setUint32(16, 0x4e4f534a, true);
  u8.set(jsonBytes, 20);
  let at = 20 + jsonBytes.length;
  dv.setUint32(at, binLength, true); dv.setUint32(at + 4, 0x004e4942, true);
  u8.set(posBytes, at + 8);
  u8.set(idxBytes, at + 8 + posBytes.length);
  window.__glb = out;
  const L = await import(new URL('js/engines/glb-loader.js', location.href).href);
  const g = L.parseGLB(out);
  return { triangles: g.triangles, count: g.count, hasNormals: g.normals.length === g.positions.length };
});
check('قارئ GLB بيفك الملف ويطلع مثلثات', built.triangles === 1 && built.count === 3, `${built.triangles} مثلث · ${built.count} رأس`);
check('وبيحسب نرمال لما الملف مافيهوش', built.hasNormals === true, '');

// the panel imports it through the real file input and draws it
const imported = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('scene3d');
  await new Promise((r) => setTimeout(r, 500));
  const file = document.getElementById('sd-file');
  const dt = new DataTransfer();
  dt.items.add(new File([new Blob([window.__glb])], 'tri.glb', { type: 'model/gltf-binary' }));
  file.files = dt.files;
  file.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 900));
  const cv = document.getElementById('sd-view');
  const gl = cv.getContext('webgl', { preserveDrawingBuffer: true });
  const px = new Uint8Array(4 * cv.width * cv.height);
  gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let opaque = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 10) opaque++;
  return { label: document.getElementById('sd-model').textContent, opaque, total: cv.width * cv.height };
});
check('الاستيراد بيعرض اسم الملف وعدد المثلثات', /tri\.glb/.test(imported.label) && /1 مثلث/.test(imported.label), imported.label.slice(0, 50));
check('والموديل المستورد مرسوم فعلًا', imported.opaque > imported.total * 0.02, `${Math.round(100 * imported.opaque / imported.total)}% من الكادر`);

// the imported model bakes into the design like any other 3D view
const added = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const before = store.doc.layers.length;
  document.getElementById('sd-add').click();
  await new Promise((r) => setTimeout(r, 900));
  const layer = store.doc.layers[store.doc.layers.length - 1];
  const op = (layer?.ops || []).find((o) => o.type === 'image');
  return { before, after: store.doc.layers.length, isPng: (op?.src || '').startsWith('data:image/png') };
});
check('الموديل المستورد بيتحوّل لطبقة صورة', added.after === added.before + 1 && added.isPng, `${added.before} → ${added.after}`);

// a broken file is refused with a message, not a crash
const broken = await page.evaluate(async () => {
  const L = await import(new URL('js/engines/glb-loader.js', location.href).href);
  let reason = '';
  try { L.parseGLB(new TextEncoder().encode('definitely not a glb').buffer); } catch (err) { reason = err.message; }
  let reason2 = '';
  try {
    // valid container, but no triangles inside
    const jsonStr = JSON.stringify({ asset: { version: '2.0' }, scenes: [{ nodes: [] }] });
    const bytes = new TextEncoder().encode(jsonStr.padEnd(Math.ceil(jsonStr.length / 4) * 4, ' '));
    const total = 12 + 8 + bytes.length;
    const buf = new ArrayBuffer(total);
    const dv = new DataView(buf);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
    dv.setUint32(12, bytes.length, true); dv.setUint32(16, 0x4e4f534a, true);
    new Uint8Array(buf).set(bytes, 20);
    L.parseGLB(buf);
  } catch (err) { reason2 = err.message; }
  return { reason, reason2 };
});
check('ملف مش GLB بيترفض برسالة', /not a GLB/.test(broken.reason), broken.reason.slice(0, 40));
check('ملف GLB فاضي من المثلثات بيترفض برسالة', /no triangles/.test(broken.reason2), broken.reason2.slice(0, 40));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/980-glb.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
