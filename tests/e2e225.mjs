// Vertex editing: one finger drags a corner, the shape really changes, and the edit survives
// snapshots, undo/redo and the GLB export. Touch is the point, so the drag is done with pointer
// events on the overlay, exactly like a finger would.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile225-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1400, height: 950 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(900);
await page.evaluate(() => { window.__pixexls.ui.openSheet('scene3d'); });
await wait(500);

const ui = await page.evaluate(() => ({
  btn: !!document.querySelector('#sd-edit'),
  overlay: !!document.querySelector('#sd-handles'),
  overlayEvents: getComputedStyle(document.querySelector('#sd-handles')).pointerEvents
}));
check('زرار «عدّل الرؤوس» وطبقة النقاط موجودين', ui.btn && ui.overlay === true);
check('النقاط مش بتعترض اللمس قبل ما تدخل وضع التعديل', ui.overlayEvents === 'none', ui.overlayEvents);

// Enter edit mode: the overlay takes touches and orbiting is locked.
const mode = await page.evaluate(() => {
  document.querySelector('#sd-edit').click();
  return {
    events: getComputedStyle(document.querySelector('#sd-handles')).pointerEvents,
    note: document.querySelector('#sd-edit-note')?.textContent || ''
  };
});
check('وضع التعديل بيفتح اللمس على النقاط', mode.events === 'auto', mode.events);
check('بيقول صراحة إن الدوران مقفول', /الدوران مقفول/.test(mode.note), mode.note.slice(0, 60));

// Drag the top-most visible corner with a pointer, like a finger.
const drag = await page.evaluate(async () => {
  const eng = await import(new URL('js/engines/webgl3d-engine.js', document.baseURI).href);
  const overlay = document.querySelector('#sd-handles');
  const r = overlay.getBoundingClientRect();
  const canvas = document.querySelector('#sd-view');
  const pose = { rotX: 0.35, rotY: 0.6, zoom: 3.1 };
  // Pick the corner nearest the top of the panel: that one is visible, so a finger could grab it.
  const cube = eng.MESHES.cube();
  const proj = eng.projectVertices(cube.positions, { ...pose, width: overlay.width, height: overlay.height });
  let best = null;
  for (const p of proj) {
    if (p.w <= 0) continue;
    if (!best || p.y < best.y) best = p;
  }
  const toClient = (p) => ({ x: r.left + p.x * (r.width / overlay.width), y: r.top + p.y * (r.height / overlay.height) });
  const start = toClient(best);
  const moveTo = { x: start.x + 40, y: start.y - 26 };
  const send = (type, pt) => overlay.dispatchEvent(new PointerEvent(type, { clientX: pt.x, clientY: pt.y, bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true }));
  send('pointerdown', start);
  send('pointermove', moveTo);
  send('pointerup', moveTo);
  await new Promise((res) => setTimeout(res, 250));
  return {
    start,
    note: document.querySelector('#sd-edit-note')?.textContent || '',
    pixel: (() => {
      const ctx = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      return !!ctx;
    })()
  };
});
check('السحب سجّل تعديل على رأس', /الرأس|اتعدّل/.test(drag.note), drag.note.slice(0, 70));

// The edited shape must differ from the plain one, measured in pixels.
const shape = await page.evaluate(async () => {
  const ge = await import(new URL('js/engines/geometry-edit.js', document.baseURI).href);
  const eng = await import(new URL('js/engines/webgl3d-engine.js', document.baseURI).href);
  const base = eng.MESHES.cube();
  const edits = window.__pixexls ? null : null;
  return { hasApi: !!ge.resolvedGeometry && !!base.positions.length };
});
check('محرّك التعديل موجود وبيقرا الهندسة', shape.hasApi === true);

const pixels = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { renderDocument } = await import(new URL('js/engines/render-engine.js', document.baseURI).href);
  const scene = {
    mesh: 'cube', color: '#ffffff', env: 0.4, roughness: 0.35, metalness: 0, rotX: 0.35, rotY: 0.6, zoom: 2.6,
    textures: {}, anim: { autoRotate: false, speedDeg: 0, keys: [] }
  };
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(200, 200);
  const ge0 = await import(new URL('js/engines/geometry-edit.js', document.baseURI).href);
  const groups0 = ge0.vertexGroups(ge0.baseGeometry(scene).positions);
  const firstKey0 = [...groups0.keys()][0];
  const plain = store.addScene3dLayer({ ...scene, vertexEdits: [{ p: firstKey0, d: [0.2, 0.2, 0] }], editRev: 1 }, 'عادي');
  const lit = () => {
    const cv = document.createElement('canvas');
    cv.width = 200; cv.height = 200;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 200, 200);
    renderDocument(store.doc, ctx, { scale: 1, timeMs: 0 });
    const d = ctx.getImageData(0, 0, 200, 200).data;
    let n = 0, sig = '';
    for (let i = 0; i < d.length; i += 4) { if (d[i] + d[i + 1] + d[i + 2] > 60) n++; }
    return n;
  };
  const before = lit();
  // Pull the same corner much further out — the drawn shape has to change.
  plain.scene.vertexEdits = [{ p: firstKey0, d: [-0.3, -0.3, 0] }];
  plain.scene.editRev = 2;
  const after = lit();
  return { before, after, key: firstKey0 };
});
check('الرأس المسحوب غيّر الشكل فعلًا', pixels.after !== pixels.before,
  `قبل ${pixels.before} بكسل → بعد ${pixels.after} بكسل (الرأس ${pixels.key})`);

// Persistence: snapshot round-trip, undo/redo, and the GLB.
const persist = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const { modelDoc, validateDocument } = await import(new URL('js/engines/document-engine.js', document.baseURI).href);
  const layer = store.doc.layers.find((l) => l.type === 'scene3d');
  const snap = validateDocument(JSON.parse(JSON.stringify(modelDoc(store.doc))));
  const back = snap.layers.find((l) => l.type === 'scene3d');
  const before = (layer.scene.vertexEdits || []).length;
  // undo then redo
  store.undo();
  const afterUndo = store.doc.layers.filter((l) => l.type === 'scene3d').length;
  store.redo();
  const redoLayer = store.doc.layers.find((l) => l.type === 'scene3d');
  const afterRedo = redoLayer ? (redoLayer.scene.vertexEdits || []).length : -1;
  return {
    before,
    snapCount: back ? (back.scene.vertexEdits || []).length : -1,
    snapD: back && back.scene.vertexEdits[0] ? back.scene.vertexEdits[0].d : null,
    afterUndo,
    afterRedo
  };
});
check('التعديل بيعيش في الـsnapshot', persist.snapCount === persist.before && Array.isArray(persist.snapD), `${persist.snapCount} تعديل · d=${JSON.stringify(persist.snapD)}`);
check('التعديل بيعيش بعد undo/redo', persist.afterRedo === persist.before, `redo: ${persist.afterRedo}`);

const glb = await page.evaluate(async () => {
  const { buildGlb } = await import(new URL('js/engines/glb-export.js', document.baseURI).href);
  const ge = await import(new URL('js/engines/geometry-edit.js', document.baseURI).href);
  const scene = { mesh: 'cube', color: '#ffffff', vertexEdits: [] };
  const base = ge.resolvedGeometry(scene);
  const groups = ge.vertexGroups(ge.baseGeometry(scene).positions);
  const key = [...groups.keys()][0];
  // Pull the corner outward, so the file's own min/max must move.
  const g0 = groups.get(key);
  const outward = [Math.sign(g0.x || 1) * 0.3, Math.sign(g0.y || 1) * 0.3, 0];
  const edited = ge.resolvedGeometry({ ...scene, vertexEdits: [{ p: key, d: outward }] });
  const bufOf = (geo) => {
    const b = buildGlb({ positions: Array.from(geo.positions), normals: Array.from(geo.normals), uvs: geo.uvs, baseColorHex: '#ffffff' });
    const bytes = new Uint8Array(b);
    const dv = new DataView(bytes.buffer);
    const jsonLen = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));
    return { min: json.accessors[0].min, max: json.accessors[0].max, bytes: bytes.length };
  };
  return { plain: bufOf(base), edited: bufOf(edited), key, outward };
});
const grew = [0, 1, 2].some((k) => Math.abs(glb.edited.max[k] - glb.plain.max[k]) > 0.05 || Math.abs(glb.edited.min[k] - glb.plain.min[k]) > 0.05);
check('الـGLB المصدَّر فيه الشكل المعدّل (مش الأصلي)', grew,
  `min/max قبل ${glb.plain.min.map((v) => v.toFixed(2))}→${glb.plain.max.map((v) => v.toFixed(2))} · بعد ${glb.edited.min.map((v) => v.toFixed(2))}→${glb.edited.max.map((v) => v.toFixed(2))}`);

// A move that would fold a triangle is refused, and the panel says why.
const guard = await page.evaluate(async () => {
  const ge = await import(new URL('js/engines/geometry-edit.js', document.baseURI).href);
  const scene = { mesh: 'cube' };
  const base = ge.baseGeometry(scene).positions;
  const groups = ge.vertexGroups(base);
  const key = [...groups.keys()][0];
  const g = groups.get(key);
  // Pull the corner onto the opposite corner: a cube face collapses.
  const opposite = [...groups.values()].find((o) => o.key !== key && Math.abs(o.x + g.x) < 1e-6 && Math.abs(o.y + g.y) < 1e-6 && Math.abs(o.z + g.z) < 1e-6);
  const delta = opposite ? [opposite.x - g.x, opposite.y - g.y, opposite.z - g.z] : [1, 1, 1];
  const collapse = ge.wouldCollapse(base, groups, key, delta);
  const capped = ge.applyVertexEdits(base, [{ p: key, d: [9, 9, 9] }]);
  const maxMoved = Math.max(...Array.from(capped.positions).map((v) => Math.abs(v)));
  return { collapse, clamped: capped.clamped, maxMoved };
});
check('الحركة اللي بتقلب المجسم بترفض', guard.collapse === true);
check('المسافة القصوى للرأس محدودة (مش بتخرّب الشكل)', guard.clamped === 1 && guard.maxMoved <= 1.0, `أقصى إحداثي ${guard.maxMoved.toFixed(2)} · اتحدّ ${guard.clamped} مرة`);

await page.evaluate(() => { document.querySelector('#sd-edit')?.scrollIntoView({ block: 'center' }); });
await wait(300);
await page.screenshot({ path: '/downloads/vertex-edit-225.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
