// 3D panel — orbit a WebGL mesh and bake it into the design as an image layer.
import { getLang } from '../../core/i18n.js';
import { checkFile, reasonText } from '../../engines/file-guard.js';
import { createRenderer, renderToDataUrl, MESH_NAMES } from '../../engines/webgl3d-engine.js';
import { parseGLB } from '../../engines/glb-loader.js';
import { buildGlb, imageToPngBytes } from '../../engines/glb-export.js';
import { MESHES } from '../../engines/webgl3d-engine.js';
import { scene3dPoseAt, defaultSceneAnim } from '../../engines/scene3d-layer.js';
import { projectVertices } from '../../engines/webgl3d-engine.js';
import { vertexGroups, baseGeometry, applyVertexEdits, recomputeNormals, wouldCollapse, resolvedGeometry } from '../../engines/geometry-edit.js';

const esc = (v) => String(v == null ? '' : v).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

const state = { mesh: 'cube', rotX: 0.35, rotY: 0.6, zoom: 3.1, color: '#7c5cff', transparent: true, env: 0.45, roughness: 0.35, metalness: 0, normalImage: null, normalName: '', normalScale: 1, envImage: null, envName: '', timeMs: 0, playing: false, keyScale: 1, editMode: false, vertexEdits: [], editRev: 0, anim: defaultSceneAnim(), textureDataUrl: '', normalDataUrl: '', envDataUrl: '', geometry: null, modelName: '', textureImage: null, textureName: '' };

export function scene3dSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const html = `
    <div class="group">
      <h3>${L('شكل ثلاثي الأبعاد', '3D shape')}</h3>
      <div class="row wrap" style="gap:4px">
        ${MESH_NAMES.map((m) => `<button class="chip ${!state.geometry && state.mesh === m.id ? 'on' : ''}" data-mesh="${m.id}">${ar ? m.ar : m.en}</button>`).join('')}
        <button class="chip" id="sd-import">${L('استورد ملف GLB', 'Import a GLB')}</button>
        <input type="file" id="sd-file" accept=".glb,model/gltf-binary" hidden>
        <button class="chip" id="sd-texture">${L('خامة (صورة)', 'Texture (image)')}</button>
        <input type="file" id="sd-tex-file" accept="image/*" hidden>
        <button class="chip" id="sd-tex-clear" hidden>${L('شيل الخامة', 'Remove texture')}</button>
        <button class="chip" id="sd-normal">${L('خريطة نتوءات (normal)', 'Normal map')}</button>
        <input type="file" id="sd-norm-file" accept="image/*" hidden>
        <button class="chip" id="sd-norm-clear" hidden>${L('شيل النتوءات', 'Remove normal map')}</button>
        <button class="chip" id="sd-envmap">${L('صورة بيئة (HDRI)', 'Environment photo')}</button>
        <input type="file" id="sd-envmap-file" accept="image/*" hidden>
        <button class="chip" id="sd-envmap-clear" hidden>${L('شيل صورة البيئة', 'Remove environment')}</button>
      </div>
      <p class="small-note" id="sd-norm-name"></p>
      <p class="small-note" id="sd-envmap-name"></p>
      <p class="small-note" id="sd-tex-name"></p>
      <p class="small-note" id="sd-model">${state.geometry ? esc(state.modelName) : L('أو استورد موديل .glb من برنامج 3D تاني (هندسة وتحويلات فقط — من غير خامات).', 'Or import a .glb model from another 3D tool (geometry and transforms only — no materials).')}</p>
      <div class="row wrap" style="gap:8px;margin-top:8px;align-items:center">
        <label class="lbl">${L('اللون', 'Colour')}</label>
        <input type="color" id="sd-color" value="${state.color}">
        <label class="row" style="gap:6px;align-items:center">
          <input type="checkbox" id="sd-transparent" ${state.transparent ? 'checked' : ''}>
          <span class="small-note">${L('خلفية شفافة', 'Transparent background')}</span>
        </label>
      </div>
      <div class="row wrap" style="gap:8px;margin-top:6px;align-items:center">
        <label class="lbl" for="sd-env">${L('انعكاس البيئة', 'Environment reflection')}</label>
        <input type="range" id="sd-env" min="0" max="100" value="${Math.round(state.env * 100)}" style="flex:1;min-width:120px">
        <span class="small-note" id="sd-env-val">${Math.round(state.env * 100)}%</span>
      </div>
      <div class="row wrap" style="gap:8px;margin-top:4px;align-items:center">
        <label class="lbl" for="sd-rough">${L('خشونة السطح', 'Surface roughness')}</label>
        <input type="range" id="sd-rough" min="0" max="100" value="${Math.round(state.roughness * 100)}" style="flex:1;min-width:120px">
        <span class="small-note" id="sd-rough-val">${Math.round(state.roughness * 100)}%</span>
      </div>
      <div class="row wrap" style="gap:8px;margin-top:4px;align-items:center">
        <label class="lbl" for="sd-metal">${L('معدن', 'Metal')}</label>
        <input type="range" id="sd-metal" min="0" max="100" value="${Math.round(state.metalness * 100)}" style="flex:1;min-width:120px">
        <span class="small-note" id="sd-metal-val">${Math.round(state.metalness * 100)}%</span>
      </div>
      <div class="row wrap" style="gap:8px;margin-top:4px;align-items:center">
        <label class="lbl" for="sd-nmap">${L('قوة النتوءات', 'Normal strength')}</label>
        <input type="range" id="sd-nmap" min="0" max="300" value="${Math.round(state.normalScale * 100)}" style="flex:1;min-width:120px">
        <span class="small-note" id="sd-nmap-val">${Math.round(state.normalScale * 100)}%</span>
      </div>
    </div>
    <div class="group">
      <h3>${L('حركة', 'Motion')}</h3>
      <div class="row wrap" style="gap:8px;align-items:center">
        <label class="row" style="gap:6px;align-items:center">
          <input type="checkbox" id="sd-auto" ${state.anim.autoRotate ? 'checked' : ''}>
          <span class="small-note">${L('دوران تلقائي', 'Auto-rotate')}</span>
        </label>
        <label class="lbl">${L('المحور', 'Axis')}</label>
        <select id="sd-axis" class="input" style="width:auto">
          <option value="y" ${state.anim.axis === 'y' ? 'selected' : ''}>Y</option>
          <option value="x" ${state.anim.axis === 'x' ? 'selected' : ''}>X</option>
        </select>
      </div>
      <div class="row wrap" style="gap:8px;margin-top:4px;align-items:center">
        <label class="lbl" for="sd-speed">${L('السرعة (درجة/ثانية)', 'Speed (deg/sec)')}</label>
        <input type="range" id="sd-speed" min="0" max="180" value="${Math.round(state.anim.speedDeg)}" style="flex:1;min-width:120px">
        <span class="small-note" id="sd-speed-val">${Math.round(state.anim.speedDeg)}°/s</span>
      </div>
      <div class="row wrap" style="gap:8px;margin-top:4px;align-items:center">
        <label class="lbl" for="sd-keyscale">${L('مقاس المفتاح', 'Key size')}</label>
        <input type="range" id="sd-keyscale" min="50" max="250" value="${Math.round((state.keyScale || 1) * 100)}" style="flex:1;min-width:120px">
        <span class="small-note" id="sd-keyscale-val">${Math.round((state.keyScale || 1) * 100)}%</span>
      </div>
      <div class="row wrap" style="gap:6px;margin-top:6px;align-items:center">
        <button class="btn" id="sd-key">${L('أضف مفتاح عند الزمن الحالي', 'Add a key at this time')}</button>
        <button class="btn" id="sd-play">${L('شغّل', 'Play')}</button>
        <button class="btn" id="sd-keys-clear">${L('امسح المفاتيح', 'Clear keys')}</button>
        <span class="small-note" id="sd-time">0.00s · 0 ${L('مفتاح', 'keys')}</span>
      </div>
      <p class="small-note" id="sd-keys"></p>
    </div>
    <div class="group">
      <div style="position:relative;display:inline-block;max-width:100%">
      <canvas id="sd-view" width="520" height="360" style="width:100%;max-width:520px;border-radius:10px;background:
        repeating-conic-gradient(#1b1b22 0% 25%, #23232c 0% 50%) 50% / 18px 18px;cursor:grab;touch-action:none"></canvas>
      <canvas id="sd-handles" width="520" height="360" style="position:absolute;left:0;top:0;touch-action:none;pointer-events:none"></canvas>
      </div>
      <p class="small-note">${L('اسحب بالماوس أو بإصبعك بتلف المجسم. ده WebGL حقيقي جوه البرنامج — من غير مكتبات ولا إنترنت.', 'Drag with the mouse or a finger to orbit. This is real WebGL inside the editor — no library, no network.')}</p>
      <div class="row wrap" style="margin-top:6px">
        <button class="btn primary" id="sd-add">${L('أضف للتصميم', 'Add to the design')}</button>
        <button class="btn" id="sd-reset">${L('رجّع الزاوية', 'Reset the angle')}</button>
        <button class="btn" id="sd-glb">${L('نزّل GLB', 'Download GLB')}</button>
        <button class="btn primary" id="sd-live">${L('أضف كطبقة متحركة', 'Add as a moving layer')}</button>
      </div>
      <div class="row wrap" style="margin-top:6px;gap:6px;align-items:center">
        <button class="btn" id="sd-edit">${L('عدّل الرؤوس', 'Edit vertices')}</button>
        <button class="btn" id="sd-edit-clear" hidden>${L('امسح التعديلات', 'Clear the edits')}</button>
        <span class="small-note" id="sd-edit-note"></span>
      </div>
      <p class="small-note">${L('ملف .glb بيفتح في Blender أو أي برنامج 3D — فيه الهندسة والخامة واللون، من غير زاوية الكاميرا.', 'The .glb opens in Blender or any 3D tool — geometry, texture and colour travel; the camera angle does not.')}</p>
      <p class="small-note" id="sd-note"></p>
    </div>`;

  const bind = (root) => {
    const canvas = root.querySelector('#sd-view');
    const note = root.querySelector('#sd-note');
    const renderer = createRenderer(canvas);
    if (!renderer) {
      if (note) note.textContent = L('المتصفح ده مش بيدعم WebGL، فمفيش معاينة 3D.', 'This browser has no WebGL, so there is no 3D preview.');
      // Nothing here can work without a preview: a button that opens a file picker and then does
      // nothing is worse than a button that is not there (the panel says why right above).
      root.querySelectorAll('button, input[type="file"]').forEach((el) => { el.disabled = true; });
      root.querySelectorAll('.group').forEach((g) => g.classList.add('is-off'));
      return;
    }
    renderer.setMesh(state.mesh);
    // draw() runs before the vertex-editing block below defines its handle painter, so the
    // painter is held in a slot that starts empty and is filled once it exists.
    let drawHandlesRef = null;
    const poseNow = () => scene3dPoseAt({ scene: { ...state, anim: state.anim } }, state.timeMs);
    const draw = () => {
      const pose = poseNow();
      const sized = Math.max(0.05, Number(pose.scale) || 1);
      renderer.render({
        rotX: pose.rotX, rotY: pose.rotY, zoom: Math.max(0.6, pose.zoom / sized), color: state.color, env: state.env,
        roughness: state.roughness, metalness: state.metalness, normalScale: state.normalScale,
        background: state.transparent ? null : [0.08, 0.08, 0.1]
      });
      drawHandlesRef?.();
    };
    draw();

    // ---------- vertex editing ----------
    const handles = root.querySelector('#sd-handles');
    const hctx = handles ? handles.getContext('2d') : null;
    const editNote = root.querySelector('#sd-edit-note');
    const editBtn = root.querySelector('#sd-edit');
    const editClear = root.querySelector('#sd-edit-clear');
    const sceneOf = () => ({ ...state, anim: state.anim });
    const editGeometry = () => resolvedGeometry(sceneOf());
    const groupCache = () => vertexGroups(baseGeometry(sceneOf()).positions);
    const say = (msg) => { if (editNote) editNote.textContent = msg; };

    // The overlay sits exactly on top of the view canvas: same box, same pixel size, so a handle
    // lands on the corner it belongs to on a phone and on a desktop.
    const syncOverlay = () => {
      if (!handles || !canvas) return;
      const w = canvas.offsetWidth || 520;
      const h = canvas.offsetHeight || 360;
      if (handles.width !== w || handles.height !== h) { handles.width = w; handles.height = h; }
      handles.style.left = `${canvas.offsetLeft}px`;
      handles.style.top = `${canvas.offsetTop}px`;
      handles.style.width = `${w}px`;
      handles.style.height = `${h}px`;
    };

    const drawHandles = () => {
      if (!hctx) return;
      syncOverlay();
      hctx.clearRect(0, 0, handles.width, handles.height);
      if (!state.editMode) return;
      const pose = poseNow();
      const size = Math.max(0.05, Number(pose.scale) || 1);
      const geo = editGeometry();
      const groups = vertexGroups(baseGeometry(sceneOf()).positions);
      const proj = projectVertices(geo.positions, {
        rotX: pose.rotX, rotY: pose.rotY, zoom: Math.max(0.6, pose.zoom / size),
        width: handles.width, height: handles.height
      });
      // One dot per corner (all copies of a corner project to the same place).
      const seen = new Set();
      const edited = new Set(state.vertexEdits.map((e) => e.p));
      for (const [key, g] of groups) {
        const p = proj[g.indices[0]];
        if (!p || p.w <= 0) continue;
        const tag = `${Math.round(p.x)},${Math.round(p.y)}`;
        if (seen.has(tag)) continue;
        seen.add(tag);
        hctx.beginPath();
        hctx.arc(p.x, p.y, edited.has(key) ? 7 : 5, 0, Math.PI * 2);
        hctx.fillStyle = edited.has(key) ? '#ffb340' : 'rgba(255,255,255,.85)';
        hctx.fill();
        hctx.strokeStyle = 'rgba(0,0,0,.55)';
        hctx.lineWidth = 1.5;
        hctx.stroke();
      }
    };

    const nearestHandle = (px, py) => {
      const pose = poseNow();
      const size = Math.max(0.05, Number(pose.scale) || 1);
      const geo = editGeometry();
      const groups = vertexGroups(baseGeometry(sceneOf()).positions);
      const proj = projectVertices(geo.positions, {
        rotX: pose.rotX, rotY: pose.rotY, zoom: Math.max(0.6, pose.zoom / size),
        width: handles.width, height: handles.height
      });
      let best = null;
      for (const [key, g] of groups) {
        const p = proj[g.indices[0]];
        if (!p || p.w <= 0) continue;
        const d = Math.hypot(p.x - px, p.y - py);
        if (d < 26 && (!best || d < best.d)) best = { key, d, x: p.x, y: p.y };
      }
      return best;
    };

    drawHandlesRef = drawHandles;
    let grab = null;
    const localPoint = (e) => {
      const r = handles.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (handles.width / r.width), y: (e.clientY - r.top) * (handles.height / r.height) };
    };
    const onHandleDown = (e) => {
      if (!state.editMode) return;
      e.preventDefault();
      const p = localPoint(e);
      const hit = nearestHandle(p.x, p.y);
      if (!hit) { say(L('دوس على نقطة بيضا عشان تسحب رأس.', 'Tap a white dot to drag that vertex.')); return; }
      grab = { key: hit.key, start: p, base: editGeometry().positions, moved: false };
      say(L(`سحبت الرأس ${hit.key}`, `Dragging vertex ${hit.key}`));
      handles.setPointerCapture?.(e.pointerId);
    };
    const onHandleMove = (e) => {
      if (!state.editMode || !grab) return;
      e.preventDefault();
      const p = localPoint(e);
      const pose = poseNow();
      const size = Math.max(0.05, Number(pose.scale) || 1);
      const zoom = Math.max(0.6, pose.zoom / size);
      // Screen pixels to world units, then undo the model rotation so the drag follows the finger.
      const scale = (2 * Math.tan(Math.PI / 8) * zoom) / handles.height;
      const dxs = (p.x - grab.start.x) * scale;
      const dys = -(p.y - grab.start.y) * scale;
      const cy = Math.cos(pose.rotY), sy = Math.sin(pose.rotY);
      const cx = Math.cos(pose.rotX), sx = Math.sin(pose.rotX);
      // R = Ry * Rx ; world = R^T * cameraDelta
      const camX = dxs, camY = dys, camZ = 0;
      const ix = camX * cy + camY * sx * sy - camZ * cx * sy;
      const iy = camY * cx + camZ * sx;
      const iz = -camX * sy + camY * sx * cy + camZ * cx * cy;
      const delta = [ix, iy, iz];
      const groups = vertexGroups(baseGeometry(sceneOf()).positions);
      if (wouldCollapse(grab.base, groups, grab.key, delta)) {
        say(L('الحركة دي بتقلب المجسم (مثلث بيمسح) — مرفوضة.', 'That move would turn the mesh inside out — refused.'));
        return;
      }
      grab.moved = true;
      grab.delta = delta;
      const others = state.vertexEdits.filter((v) => v.p !== grab.key);
      state.vertexEdits = [...others, { p: grab.key, d: delta }];
      state.editRev = (state.editRev || 0) + 1;
      draw();
      drawHandles();
      say(L(`الرأس ${grab.key}: ${delta.map((v) => v.toFixed(2)).join(' / ')}`, `Vertex ${grab.key}: ${delta.map((v) => v.toFixed(2)).join(' / ')}`));
    };
    const onHandleUp = () => {
      if (grab && grab.moved) {
        const count = state.vertexEdits.length;
        say(L(`اتعدّل ${count} رأس — التعديل بيتحفظ في الطبقة والـGLB.`, `${count} vertex edited — the change goes into the layer and the GLB.`));
        if (editClear) editClear.hidden = false;
      }
      grab = null;
    };
    if (handles) {
      handles.style.pointerEvents = 'none';
      handles.addEventListener('pointerdown', onHandleDown);
      handles.addEventListener('pointermove', onHandleMove);
      handles.addEventListener('pointerup', onHandleUp);
      handles.addEventListener('pointercancel', onHandleUp);
    }
    editBtn?.addEventListener('click', () => {
      state.editMode = !state.editMode;
      if (handles) handles.style.pointerEvents = state.editMode ? 'auto' : 'none';
      if (handles) handles.style.cursor = state.editMode ? 'crosshair' : 'default';
      editBtn.classList.toggle('primary', state.editMode);
      // One finger edits, so orbiting is off while the mode is on — that is the whole point of an
      // explicit mode instead of guessing what the finger meant.
      canvas.style.cursor = state.editMode ? 'default' : 'grab';
      say(state.editMode
        ? L('وضع التعديل: إصبع واحد بيسحب رأس. الدوران مقفول — اقفل الوضع عشان تلف المجسم.', 'Edit mode: one finger drags a vertex. Orbiting is off — turn the mode off to spin the object.')
        : L('وضع التعديل مقفول.', 'Edit mode is off.'));
      drawHandles();
    });
    editClear?.addEventListener('click', () => {
      state.vertexEdits = [];
      state.editRev = (state.editRev || 0) + 1;
      editClear.hidden = true;
      say(L('اتمسحت كل تعديلات الرؤوس.', 'All vertex edits cleared.'));
      draw();
      drawHandles();
    });

    let dragging = null;
    const onDown = (e) => {
      if (state.editMode) return;
      dragging = { x: e.clientX, y: e.clientY };
      canvas.style.cursor = 'grabbing';
      canvas.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e) => {
      if (!dragging) return;
      state.rotY += (e.clientX - dragging.x) * 0.01;
      state.rotX = Math.max(-1.4, Math.min(1.4, state.rotX + (e.clientY - dragging.y) * 0.01));
      dragging = { x: e.clientX, y: e.clientY };
      draw();
    };
    const onUp = () => { dragging = null; canvas.style.cursor = 'grab'; };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointerleave', onUp);

    root.querySelectorAll('[data-mesh]').forEach((btn) => btn.addEventListener('click', () => {
      state.mesh = btn.dataset.mesh;
      state.geometry = null;
      state.modelName = '';
      root.querySelectorAll('[data-mesh]').forEach((b) => b.classList.toggle('on', b === btn));
      const label = root.querySelector('#sd-model');
      if (label) label.textContent = L('شكل جاهز من البرنامج.', 'A built-in shape.');
      renderer.setMesh(state.mesh);
      draw();
    }));

    const texFile = root.querySelector('#sd-tex-file');
    const texName = root.querySelector('#sd-tex-name');
    const texClear = root.querySelector('#sd-tex-clear');
    root.querySelector('#sd-texture')?.addEventListener('click', () => texFile?.click());
    texFile?.addEventListener('change', async () => {
      const f = texFile.files && texFile.files[0];
      if (!f) return;
      // Bytes first (req. 336): a renamed page would otherwise reach the image decoder.
      const guard = await checkFile(f, { expect: 'image' }).catch(() => ({ ok: false, reason: 'read' }));
      if (!guard.ok) {
        if (texName) texName.textContent = `${reasonText(guard.reason, getLang() === 'ar')} — ${f.name}`;
        return;
      }
      const img = new Image();
      const url = URL.createObjectURL(f);
      img.onload = () => {
        state.textureImage = img;
        state.textureName = f.name;
        renderer.setTexture(img);
        draw();
        if (texName) texName.textContent = `${L('الخامة', 'Texture')}: ${f.name}`;
        if (texClear) texClear.hidden = false;
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        if (texName) texName.textContent = L('الصورة مرفوضة', 'That image could not be read');
        URL.revokeObjectURL(url);
      };
      img.src = url;
    });
    texClear?.addEventListener('click', () => {
      state.textureImage = null;
      state.textureName = '';
      renderer.setTexture(null);
      draw();
      if (texName) texName.textContent = L('مفيش خامة — اللون هو اللي بيظهر.', 'No texture — the colour shows.');
      texClear.hidden = true;
    });

    const normFile = root.querySelector('#sd-norm-file');
    const normName = root.querySelector('#sd-norm-name');
    const normClear = root.querySelector('#sd-norm-clear');
    root.querySelector('#sd-normal')?.addEventListener('click', () => normFile?.click());
    normFile?.addEventListener('change', async () => {
      const f = normFile.files && normFile.files[0];
      if (!f) return;
      // Bytes first (req. 336): a renamed page would otherwise reach the image decoder.
      const guard = await checkFile(f, { expect: 'image' }).catch(() => ({ ok: false, reason: 'read' }));
      if (!guard.ok) {
        if (normName) normName.textContent = `${reasonText(guard.reason, getLang() === 'ar')} — ${f.name}`;
        return;
      }
      const img = new Image();
      const url = URL.createObjectURL(f);
      img.onload = () => {
        state.normalImage = img;
        state.normalName = f.name;
        renderer.setNormalMap(img);
        draw();
        if (normName) normName.textContent = `${L('النتوءات', 'Normal map')}: ${f.name} · ${img.naturalWidth}×${img.naturalHeight}`;
        if (normClear) normClear.hidden = false;
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        if (normName) normName.textContent = L('الصورة مرفوضة', 'That image could not be read');
        URL.revokeObjectURL(url);
      };
      img.src = url;
    });
    normClear?.addEventListener('click', () => {
      state.normalImage = null;
      state.normalName = '';
      renderer.setNormalMap(null);
      draw();
      if (normName) normName.textContent = L('مفيش نتوءات — السطح ناعم.', 'No normal map — the surface is smooth.');
      normClear.hidden = true;
    });

    const envFile = root.querySelector('#sd-envmap-file');
    const envName = root.querySelector('#sd-envmap-name');
    const envClear = root.querySelector('#sd-envmap-clear');
    root.querySelector('#sd-envmap')?.addEventListener('click', () => envFile?.click());
    envFile?.addEventListener('change', async () => {
      const f = envFile.files && envFile.files[0];
      if (!f) return;
      // Bytes first (req. 336): a renamed page would otherwise reach the image decoder.
      const guard = await checkFile(f, { expect: 'image' }).catch(() => ({ ok: false, reason: 'read' }));
      if (!guard.ok) {
        if (envName) envName.textContent = `${reasonText(guard.reason, getLang() === 'ar')} — ${f.name}`;
        return;
      }
      const img = new Image();
      const url = URL.createObjectURL(f);
      img.onload = () => {
        state.envImage = img;
        state.envName = f.name;
        renderer.setEnvMap(img);
        draw();
        if (envName) envName.textContent = `${L('البيئة', 'Environment')}: ${f.name} · ${img.naturalWidth}×${img.naturalHeight}${img.naturalWidth < img.naturalHeight * 1.8 ? L(' (مش صورة بانورامية ٢:١ — هتبان مسطوحة)', ' (not a 2:1 panorama — it will look flat)') : ''}`;
        if (envClear) envClear.hidden = false;
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        if (envName) envName.textContent = L('الصورة مرفوضة', 'That image could not be read');
        URL.revokeObjectURL(url);
      };
      img.src = url;
    });
    envClear?.addEventListener('click', () => {
      state.envImage = null;
      state.envName = '';
      renderer.setEnvMap(null);
      draw();
      if (envName) envName.textContent = L('مفيش صورة بيئة — الانعكاس من تدرّج سما/أرض.', 'No environment photo — the sky/ground gradient is used.');
      envClear.hidden = true;
    });

    const file = root.querySelector('#sd-file');
    root.querySelector('#sd-import')?.addEventListener('click', () => file?.click());
    file?.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const label = root.querySelector('#sd-model');
      // A .glb has its own signature (req. 336), so a renamed zip is refused before the parser runs.
      const guard = await checkFile(f, { expect: 'model' }).catch(() => ({ ok: false, reason: 'read' }));
      if (!guard.ok) {
        if (label) label.textContent = `${reasonText(guard.reason, getLang() === 'ar')} — ${f.name}`;
        return;
      }
      try {
        const geometry = parseGLB(await f.arrayBuffer());
        state.geometry = geometry;
        state.modelName = `${f.name} · ${geometry.triangles} مثلث`;
        renderer.setGeometry(geometry.positions, geometry.normals);
        draw();
        root.querySelectorAll('[data-mesh]').forEach((b) => b.classList.remove('on'));
        if (label) label.textContent = state.modelName;
      } catch (err) {
        if (label) label.textContent = L(`الملف مرفوض: ${String(err.message).slice(0, 60)}`, `File refused: ${String(err.message).slice(0, 60)}`);
      }
    });

    const wireSlider = (id, key, max = 1) => {
      root.querySelector(`#${id}`)?.addEventListener('input', (e) => {
        state[key] = Math.max(0, Math.min(max * 100, Number(e.target.value) || 0)) / 100;
        const out = root.querySelector(`#${id}-val`);
        if (out) out.textContent = `${Math.round(state[key] * 100)}%`;
        draw();
      });
    };
    wireSlider('sd-rough', 'roughness');
    wireSlider('sd-nmap', 'normalScale', 3);
    wireSlider('sd-metal', 'metalness');
    root.querySelector('#sd-env')?.addEventListener('input', (e) => {
      state.env = Math.max(0, Math.min(100, Number(e.target.value) || 0)) / 100;
      const out = root.querySelector('#sd-env-val');
      if (out) out.textContent = `${Math.round(state.env * 100)}%`;
      draw();
    });
    root.querySelector('#sd-color')?.addEventListener('input', (e) => { state.color = e.target.value; draw(); });
    root.querySelector('#sd-transparent')?.addEventListener('change', (e) => { state.transparent = e.target.checked; draw(); });
    root.querySelector('#sd-reset')?.addEventListener('click', () => {
      state.rotX = 0.35; state.rotY = 0.6; state.zoom = 3.1; draw();
    });

    root.querySelector('#sd-glb')?.addEventListener('click', async () => {
      const btn = root.querySelector('#sd-glb');
      if (btn) btn.disabled = true;
      try {
        const geo = resolvedGeometry(sceneOf());
        const png = await imageToPngBytes(state.textureImage);
        const normPng = await imageToPngBytes(state.normalImage);
        const buffer = buildGlb({
          positions: geo.positions,
          normals: geo.normals,
          uvs: geo.uvs,
          texturePng: png,
          baseColorHex: state.color,
          roughnessFactor: state.roughness,
          metallicFactor: state.metalness,
          normalPng: normPng,
          normalScale: state.normalScale,
          name: state.geometry ? (state.modelName || 'Pixexls model') : `Pixexls ${state.mesh}`
        });
        const blob = new Blob([buffer], { type: 'model/gltf-binary' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${(state.geometry ? (state.modelName || 'pixexls-model') : `pixexls-${state.mesh}`).replace(/[^\w.-]+/g, '-')}.glb`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        if (note) note.textContent = L(`GLB اتنزّل: ${(blob.size / 1024).toFixed(0)} KB · ${Math.round(geo.positions.length / 9)} مثلث`, `GLB downloaded: ${(blob.size / 1024).toFixed(0)} KB · ${Math.round(geo.positions.length / 9)} triangles`);
      } catch (err) {
        if (note) note.textContent = L(`التصدير فشل: ${String(err && err.message || err).slice(0, 60)}`, `Export failed: ${String(err && err.message || err).slice(0, 60)}`);
      }
      if (btn) btn.disabled = false;
    });

    // ---------- motion ----------
    const timeOut = root.querySelector('#sd-time');
    const keysOut = root.querySelector('#sd-keys');
    const playBtn = root.querySelector('#sd-play');
    const showTime = () => {
      if (timeOut) timeOut.textContent = `${(state.timeMs / 1000).toFixed(2)}s · ${state.anim.keys.length} ${L('مفتاح', 'keys')}`;
      if (keysOut) {
        keysOut.textContent = state.anim.keys.length
          ? state.anim.keys.map((k) => `${(k.t / 1000).toFixed(2)}s: Y ${(k.rotY * 180 / Math.PI).toFixed(0)}° · ${Math.round((k.scale || 1) * 100)}%`).join('  ·  ')
          : L('مفيش مفاتيح — الدوران التلقائي لوحده.', 'No keys — auto-rotate only.');
      }
    };
    let raf = 0;
    let last = 0;
    const stop = () => {
      state.playing = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (playBtn) playBtn.textContent = L('شغّل', 'Play');
    };
    const tick = (now) => {
      if (!state.playing) return;
      if (!last) last = now;
      const dt = Math.min(120, now - last);
      last = now;
      state.timeMs += dt;
      const span = Math.max(500, state.anim.durationMs || 3000);
      if (state.timeMs > span) state.timeMs = state.timeMs % span;
      draw();
      showTime();
      raf = requestAnimationFrame(tick);
    };
    playBtn?.addEventListener('click', () => {
      if (state.playing) { stop(); return; }
      state.playing = true;
      last = 0;
      if (playBtn) playBtn.textContent = L('وقّف', 'Stop');
      raf = requestAnimationFrame(tick);
    });
    root.querySelector('#sd-auto')?.addEventListener('change', (e) => { state.anim.autoRotate = e.target.checked; draw(); });
    root.querySelector('#sd-axis')?.addEventListener('change', (e) => { state.anim.axis = e.target.value; draw(); });
    root.querySelector('#sd-speed')?.addEventListener('input', (e) => {
      state.anim.speedDeg = Math.max(0, Math.min(180, Number(e.target.value) || 0));
      const out = root.querySelector('#sd-speed-val');
      if (out) out.textContent = `${Math.round(state.anim.speedDeg)}°/s`;
      draw();
    });
    root.querySelector('#sd-key')?.addEventListener('click', () => {
      const pose = poseNow();
      state.anim.keys.push({ t: Math.round(state.timeMs), rotX: pose.rotX, rotY: pose.rotY, zoom: pose.zoom, scale: state.keyScale || 1 });
      state.anim.keys.sort((a, b) => a.t - b.t);
      state.anim.durationMs = Math.max(500, state.anim.keys[state.anim.keys.length - 1].t);
      showTime();
      draw();
    });
    root.querySelector('#sd-keyscale')?.addEventListener('input', (e) => {
      state.keyScale = Math.max(0.5, Math.min(2.5, (Number(e.target.value) || 100) / 100));
      const out = root.querySelector('#sd-keyscale-val');
      if (out) out.textContent = `${Math.round(state.keyScale * 100)}%`;
    });
    root.querySelector('#sd-keys-clear')?.addEventListener('click', () => { state.anim.keys = []; showTime(); draw(); });
    showTime();

    // The live layer keeps the scene, so the design canvas and the MP4 exporter can ask for any
    // moment of it. Textures travel as data URLs so the project survives a reload.
    const toDataUrl = (img) => {
      if (!img) return '';
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, img.naturalWidth || img.width || 1);
      cv.height = Math.max(1, img.naturalHeight || img.height || 1);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      try { return cv.toDataURL('image/png'); } catch { return ''; }
    };
    root.querySelector('#sd-live')?.addEventListener('click', () => {
      const scene = {
        mesh: state.mesh,
        geometry: state.geometry && state.geometry.positions ? state.geometry : null,
        color: state.color,
        env: state.env,
        roughness: state.roughness,
        metalness: state.metalness,
        normalScale: state.normalScale,
        rotX: state.rotX,
        rotY: state.rotY,
        zoom: state.zoom,
        vertexEdits: state.vertexEdits.map((e) => ({ p: e.p, d: [...e.d] })),
        editRev: state.editRev || 0,
        textures: {
          base: state.textureImage ? toDataUrl(state.textureImage) : '',
          normal: state.normalImage ? toDataUrl(state.normalImage) : '',
          env: state.envImage ? toDataUrl(state.envImage) : ''
        },
        anim: {
          autoRotate: state.anim.autoRotate,
          axis: state.anim.axis,
          speedDeg: state.anim.speedDeg,
          durationMs: Math.max(500, state.anim.durationMs || 3000),
          keys: state.anim.keys.map((k) => ({ ...k }))
        }
      };
      const layer = store.addScene3dLayer(scene, L('مجسم متحرك', 'Moving 3D'));
      if (note) {
        note.textContent = layer
          ? L('اتضاف كطبقة متحركة — بيصدّر مع الـMP4 وهو بيتحرك ✓', 'Added as a moving layer — it exports with the MP4 while it moves ✓')
          : L('الإضافة فشلت', 'Could not add it');
      }
    });

    root.querySelector('#sd-add')?.addEventListener('click', () => {
      const doc = store.doc;
      if (!doc) return;
      const size = Math.min(doc.width, doc.height);
      const url = renderToDataUrl(state, size, size);
      if (!url) { if (note) note.textContent = L('الرسم فشل — جرّب شكل تاني.', 'The render failed — try another shape.'); return; }
      const layer = store.addImageLayer(url, size, size, L('مجسم 3D', '3D object'));
      if (note) note.textContent = L('اتضاف كطبقة صورة في التصميم ✓', 'Added as an image layer ✓');
      // The layer list refreshes itself off the store events; rebuilding this panel
      // would wipe the note the user just got.
      if (layer) store.bus.emit('layer:selected', layer.id);
    });
  };

  return { title: L('3D', '3D'), html, bind };
}
