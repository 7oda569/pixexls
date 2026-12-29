// GLB export: the 3D panel hands back a real .glb file that other 3D tools can open.
// The bytes are checked here (header, JSON chunk, buffer lengths) and the file is re-read by the
// app's own GLB loader, so "it downloads" is not the same as "it is a valid model".
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile218-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1400, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);

// Open the 3D panel the way a person does: the quick tool.
const opened = await page.evaluate(async () => {
  const { ui } = window.__pixexls;
  ui.openSheet('scene3d');
  await new Promise((r) => setTimeout(r, 500));
  return {
    glbBtn: !!document.querySelector('#sd-glb'),
    canvas: !!document.querySelector('#sd-view'),
    gl: !!(document.querySelector('#sd-view')?.getContext('webgl') || document.querySelector('#sd-view')?.getContext('experimental-webgl'))
  };
});
check('لوحة 3D فتحت وفيها WebGL', opened.canvas && opened.gl, `gl=${opened.gl}`);
check('زرار «نزّل GLB» موجود', opened.glbBtn === true);

// Pick the sphere, then take the file the button hands over.
await page.evaluate(() => {
  document.querySelector('[data-mesh="sphere"]')?.click();
  window.__dl = null;
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) { window.__dl = { href: this.href, name: this.download }; return; }
    return orig.call(this);
  };
});
await wait(300);
await page.evaluate(() => document.querySelector('#sd-glb').click());
await wait(900);

const dl = await page.evaluate(async () => {
  if (!window.__dl) return { ok: false };
  const res = await fetch(window.__dl.href);
  const buf = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  // Round-trip: the app's own GLB loader reads the file we just wrote.
  const { parseGLB } = await import(new URL('js/engines/glb-loader.js', document.baseURI).href);
  let rt = null;
  try { const g = parseGLB(buf.buffer); rt = { triangles: g.triangles, verts: g.positions.length / 3 }; } catch (e) { rt = { error: String(e.message) }; }
  return { ok: true, b64: btoa(bin), name: window.__dl.name, note: document.querySelector('#sd-note')?.textContent || '', rt };
});
check('الزرار نزّل ملف باسم .glb', dl.ok && /\.glb$/.test(dl.name || ''), dl.name || 'مفيش تنزيل');

if (dl.ok) {
  const buf = Buffer.from(dl.b64, 'base64');
  fs.writeFileSync('/tmp/e2e218.glb', buf);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const magic = dv.getUint32(0, true);
  const version = dv.getUint32(4, true);
  const total = dv.getUint32(8, true);
  check('ترويسة GLB صح (glTF · v2 · الطول مطابق)', magic === 0x46546c67 && version === 2 && total === buf.length, `${magic.toString(16)} v${version} ${total}/${buf.length}`);
  const jsonLen = dv.getUint32(12, true);
  const jsonType = dv.getUint32(16, true);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  check('JSON chunk سليم', jsonType === 0x4e4f534a && json.asset?.version === '2.0', `${jsonLen} بايت`);
  const binLen = dv.getUint32(20 + jsonLen, true);
  const binType = dv.getUint32(24 + jsonLen, true);
  check('BIN chunk مطابق لطول الـbuffer', binType === 0x004e4942 && binLen === json.buffers[0].byteLength, `${binLen} بايت`);
  const prim = json.meshes?.[0]?.primitives?.[0];
  const posAcc = json.accessors[prim.attributes.POSITION];
  check('فيه POSITION + NORMAL + UV ومثلثات', !!posAcc && prim.attributes.NORMAL != null && prim.attributes.TEXCOORD_0 != null && prim.mode === 4,
    `${posAcc.count} رأس · ${prim.attributes && Object.keys(prim.attributes).join('+')}`);
  const sane = posAcc.min.every((v) => Number.isFinite(v)) && posAcc.max.every((v) => Number.isFinite(v)) && posAcc.max[0] > posAcc.min[0];
  check('min/max للـPOSITION أرقام حقيقية (glTF بيطلبهم)', sane, `${posAcc.min.map((v) => v.toFixed(2))} → ${posAcc.max.map((v) => v.toFixed(2))}`);
  check('الملف بيرجع يتقرأ بمحمّل GLB بتاع البرنامج', dl.rt && !dl.rt.error && dl.rt.triangles > 1000, dl.rt?.error || `${dl.rt?.triangles} مثلث · ${dl.rt?.verts} رأس`);
  check('اللوحة قالت حجم الملف والمثلثات', /KB/.test(dl.note) && /مثلث/.test(dl.note), dl.note.slice(0, 60));
}

// A texture has to travel inside the file, not just on screen.
const tex = await page.evaluate(async () => {
  const { buildGlb } = await import(new URL('js/engines/glb-export.js', document.baseURI).href);
  const { MESHES } = await import(new URL('js/engines/webgl3d-engine.js', document.baseURI).href);
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 8;
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#ff8800'; ctx.fillRect(0, 0, 8, 8);
  const png = new Uint8Array(await (await new Promise((r) => cv.toBlob(r, 'image/png'))).arrayBuffer());
  const geo = MESHES.cube();
  const buffer = buildGlb({ positions: geo.positions, normals: geo.normals, uvs: geo.uvs, texturePng: png, baseColorHex: '#ffffff', name: 'tex-test' });
  const bytes = new Uint8Array(buffer);
  const dv = new DataView(bytes.buffer);
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));
  const { parseGLB } = await import(new URL('js/engines/glb-loader.js', document.baseURI).href);
  let rt = null;
  try { rt = parseGLB(buffer).triangles; } catch (e) { rt = 'ERR ' + e.message; }
  return {
    size: bytes.length,
    images: (json.images || []).length,
    textures: (json.textures || []).length,
    texRef: json.materials?.[0]?.pbrMetallicRoughness?.baseColorTexture?.index,
    mime: json.images?.[0]?.mimeType,
    rt
  };
});
check('الخامة بتتحفظ جوه الملف كصورة PNG', tex.images === 1 && tex.textures === 1 && tex.texRef === 0 && tex.mime === 'image/png', `${tex.images} صورة · ${tex.mime}`);
check('الملف بالخامة لسه مقروء', typeof tex.rt === 'number' && tex.rt === 12, `${tex.rt} مثلث · ${(tex.size / 1024).toFixed(1)} KB`);

await page.screenshot({ path: '/downloads/glb-export-218.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
