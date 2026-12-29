// Real 3D in WebGL — no library, no CDN, no shader files to fetch.
// The panel renders a shaded mesh you can orbit, and "add to the design" bakes the
// current view into a normal image layer, so 3D output lives in the same document
// as everything else. Honest limits: simple Lambert/specular shading, three built-in
// meshes, and it is a preview renderer, not a modelling suite.

const VERT = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec2 aUV;
uniform mat4 uProj;
uniform mat4 uModel;
uniform mat4 uView;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec2 vUV;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vWorld = world.xyz;
  vNormal = mat3(uModel) * aNormal;
  vUV = aUV;
  gl_Position = uProj * uView * world;
}`;

const FRAG = `
precision mediump float;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec2 vUV;
uniform sampler2D uTex;
uniform float uUseTex;
uniform vec3 uColor;
uniform vec3 uLight;
uniform vec3 uEye;
uniform float uEnv;      // 0 = no environment, 1 = full reflection
uniform vec3 uSky;
uniform vec3 uGround;
uniform float uRough;    // 0 = mirror-smooth, 1 = matte
uniform float uMetal;    // 0 = plastic, 1 = metal
uniform sampler2D uNormalTex;
uniform float uUseNormal;
uniform float uNormalScale;
uniform sampler2D uEnvTex;      // equirectangular photo of a place, when the user brings one
uniform float uUseEnvTex;
void main() {
  vec3 n = normalize(vNormal);
  // Normal map: the image's red/green channels tilt the surface normal. The geometry has no
  // stored tangents, so a tangent is derived from the normal itself — right for the built-in
  // shapes and good enough for imported ones (the poles of a sphere are the weak spot).
  if (uUseNormal > 0.5) {
    vec3 up = abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 t = normalize(cross(up, n));
    vec3 b = cross(n, t);
    vec3 nm = texture2D(uNormalTex, vUV).xyz * 2.0 - 1.0;
    nm.xy *= uNormalScale;
    n = normalize(t * nm.x + b * nm.y + n * nm.z);
  }
  vec3 l = normalize(uLight);
  float diff = max(dot(n, l), 0.0);
  vec3 v = normalize(uEye - vWorld);
  vec3 h = normalize(l + v);
  // Roughness widens the highlight and dims it; a smooth surface keeps a tight bright spot.
  float shininess = mix(120.0, 6.0, uRough);
  float spec = pow(max(dot(n, h), 0.0), shininess) * mix(0.9, 0.12, uRough);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.35;
  vec3 albedo = uUseTex > 0.5 ? texture2D(uTex, vUV).rgb : uColor;
  // Metal loses its diffuse colour and takes its colour into the reflection instead.
  vec3 base = albedo * (0.18 + 0.82 * diff) * (1.0 - 0.85 * uMetal);
  // Environment reflection: a procedural sky (bright above, dark below) sampled along the
  // reflected view ray, plus a soft sun spot where that ray meets the light. The Fresnel term
  // is what makes the edges of a sphere pick up the sky while the middle stays matte.
  vec3 r = reflect(-v, n);
  vec3 env = mix(uGround, uSky, smoothstep(-0.45, 0.45, r.y));
  if (uUseEnvTex > 0.5) {
    // Equirectangular lookup: longitude from the reflected x/z angle, latitude from its height.
    vec2 euv = vec2(atan(r.z, r.x) / 6.2831853 + 0.5, acos(clamp(r.y, -1.0, 1.0)) / 3.14159265);
    env = texture2D(uEnvTex, euv).rgb;
  }
  env += vec3(pow(max(dot(r, l), 0.0), 24.0) * 0.9);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 2.0) * 0.85 + 0.15;
  vec3 specTint = mix(vec3(1.0), albedo, uMetal);
  vec3 refl = env * uEnv * fres * mix(1.0, 0.35, uRough) * specTint;
  gl_FragColor = vec4(base + specTint * spec + albedo * rim * (1.0 - 0.6 * uMetal) + refl, 1.0);
}`;

// ---------- small matrix helpers (column-major, like WebGL wants) ----------
const mat4 = () => new Float32Array(16);
function identity(m) { m.fill(0); m[0] = m[5] = m[10] = m[15] = 1; return m; }
function multiply(out, a, b) {
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[0 * 4 + r] * b[c * 4 + 0] + a[1 * 4 + r] * b[c * 4 + 1] + a[2 * 4 + r] * b[c * 4 + 2] + a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}
function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  out.fill(0);
  out[0] = f / aspect; out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}
function lookAt(out, eye, center, up) {
  const z = norm(sub(eye, center));
  const x = norm(cross(up, z));
  const y = cross(z, x);
  out[0] = x[0]; out[1] = y[0]; out[2] = z[0]; out[3] = 0;
  out[4] = x[1]; out[5] = y[1]; out[6] = z[1]; out[7] = 0;
  out[8] = x[2]; out[9] = y[2]; out[10] = z[2]; out[11] = 0;
  out[12] = -dot(x, eye); out[13] = -dot(y, eye); out[14] = -dot(z, eye); out[15] = 1;
  return out;
}
function rotateY(out, a) {
  identity(out);
  const c = Math.cos(a), s = Math.sin(a);
  out[0] = c; out[2] = -s; out[8] = s; out[10] = c;
  return out;
}
function rotateX(out, a) {
  identity(out);
  const c = Math.cos(a), s = Math.sin(a);
  out[5] = c; out[6] = s; out[9] = -s; out[10] = c;
  return out;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---------- meshes ----------
function cube() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const faces = [
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] }, { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] }, { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] }
  ];
  for (const f of faces) {
    const c = [f.n[0] * 0.5, f.n[1] * 0.5, f.n[2] * 0.5];
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    const cornerUVs = [[0, 1], [1, 1], [1, 0], [0, 1], [1, 0], [0, 0]];
    for (let ci = 0; ci < corners.length; ci++) {
      const [a, b] = corners[ci];
      positions.push(c[0] + (f.u[0] * a + f.v[0] * b) * 0.5, c[1] + (f.u[1] * a + f.v[1] * b) * 0.5, c[2] + (f.u[2] * a + f.v[2] * b) * 0.5);
      normals.push(...f.n);
      uvs.push(cornerUVs[ci][0], cornerUVs[ci][1]);
    }
  }
  return { positions, normals, uvs };
}

function sphere(seg = 40, rings = 26) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const p = (i, j) => {
    const theta = (i / seg) * Math.PI * 2;
    const phi = (j / rings) * Math.PI;
    return [Math.sin(phi) * Math.cos(theta) * 0.5, Math.cos(phi) * 0.5, Math.sin(phi) * Math.sin(theta) * 0.5];
  };
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < seg; i++) {
      const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1);
      const uvA = [i / seg, j / rings], uvB = [(i + 1) / seg, j / rings];
      const uvC = [(i + 1) / seg, (j + 1) / rings], uvD = [i / seg, (j + 1) / rings];
      for (const [v, uv] of [[a, uvA], [b, uvB], [c, uvC], [a, uvA], [c, uvC], [d, uvD]]) {
        positions.push(...v); normals.push(...norm(v)); uvs.push(uv[0], uv[1]);
      }
    }
  }
  return { positions, normals, uvs };
}

function torus(seg = 48, tubeSeg = 20, R = 0.38, r = 0.16) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const point = (i, j) => {
    const u = (i / seg) * Math.PI * 2;
    const v = (j / tubeSeg) * Math.PI * 2;
    return {
      p: [(R + r * Math.cos(v)) * Math.cos(u), r * Math.sin(v), (R + r * Math.cos(v)) * Math.sin(u)],
      n: [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)]
    };
  };
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < tubeSeg; j++) {
      const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1);
      const uvA = [i / seg, j / tubeSeg], uvB = [(i + 1) / seg, j / tubeSeg];
      const uvC = [(i + 1) / seg, (j + 1) / tubeSeg], uvD = [i / seg, (j + 1) / tubeSeg];
      for (const [v, uv] of [[a, uvA], [b, uvB], [c, uvC], [a, uvA], [c, uvC], [d, uvD]]) {
        positions.push(...v.p); normals.push(...norm(v.n)); uvs.push(uv[0], uv[1]);
      }
    }
  }
  return { positions, normals, uvs };
}

export const MESHES = { cube, sphere, torus };
export const MESH_NAMES = [
  { id: 'cube', ar: 'مكعب', en: 'Cube' },
  { id: 'sphere', ar: 'كرة', en: 'Sphere' },
  { id: 'torus', ar: 'حلقة', en: 'Torus' }
];

// ---------- renderer ----------
export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: true })
    || canvas.getContext('experimental-webgl', { preserveDrawingBuffer: true, antialias: true });
  if (!gl) return null;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
    return sh;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const loc = {
    pos: gl.getAttribLocation(program, 'aPos'),
    normal: gl.getAttribLocation(program, 'aNormal'),
    uv: gl.getAttribLocation(program, 'aUV'),
    tex: gl.getUniformLocation(program, 'uTex'),
    useTex: gl.getUniformLocation(program, 'uUseTex'),
    proj: gl.getUniformLocation(program, 'uProj'),
    model: gl.getUniformLocation(program, 'uModel'),
    view: gl.getUniformLocation(program, 'uView'),
    color: gl.getUniformLocation(program, 'uColor'),
    light: gl.getUniformLocation(program, 'uLight'),
    eye: gl.getUniformLocation(program, 'uEye'),
    env: gl.getUniformLocation(program, 'uEnv'),
    envTex: gl.getUniformLocation(program, 'uEnvTex'),
    useEnvTex: gl.getUniformLocation(program, 'uUseEnvTex'),
    normalTex: gl.getUniformLocation(program, 'uNormalTex'),
    useNormal: gl.getUniformLocation(program, 'uUseNormal'),
    normalScale: gl.getUniformLocation(program, 'uNormalScale'),
    rough: gl.getUniformLocation(program, 'uRough'),
    metal: gl.getUniformLocation(program, 'uMetal'),
    sky: gl.getUniformLocation(program, 'uSky'),
    ground: gl.getUniformLocation(program, 'uGround')
  };
  const posBuf = gl.createBuffer();
  const normBuf = gl.createBuffer();
  const uvBuf = gl.createBuffer();
  let count = 0;
  let texture = null;
  let useTexture = false;
  let normalTexture = null;
  let useNormalMap = false;
  let envTexture = null;
  let useEnvMap = false;

  const uploadUvs = (uvs) => {
    // A mesh without UVs (an older GLB) still draws: it just cannot show a texture.
    const data = uvs && uvs.length === count * 2 ? uvs : new Float32Array(count * 2);
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), gl.STATIC_DRAW);
  };

  const setMesh = (name) => {
    const build = MESHES[name] || cube;
    const { positions, normals, uvs } = build();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);
    count = positions.length / 3;
    uploadUvs(uvs);
  };

  const proj = mat4(), view = mat4(), model = mat4(), ry = mat4(), rx = mat4(), tmp = mat4();

  const setTexture = (source) => {
    if (!source) { texture = null; useTexture = false; return false; }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    texture = tex;
    useTexture = true;
    return true;
  };

  const setNormalMap = (source) => {
    if (!source) { normalTexture = null; useNormalMap = false; return false; }
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.activeTexture(gl.TEXTURE0);
    normalTexture = tex;
    useNormalMap = true;
    return true;
  };

  const setEnvMap = (source) => {
    if (!source) { envTexture = null; useEnvMap = false; return false; }
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.activeTexture(gl.TEXTURE0);
    envTexture = tex;
    useEnvMap = true;
    return true;
  };

  const setGeometry = (positions, normals, uvs) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, positions instanceof Float32Array ? positions : new Float32Array(positions), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, normals instanceof Float32Array ? normals : new Float32Array(normals), gl.STATIC_DRAW);
    count = positions.length / 3;
    uploadUvs(uvs);
  };

  const render = ({ rotX = 0.35, rotY = 0.6, zoom = 3.1, color = '#7c5cff', background = null, env = 0.45, roughness = 0.35, metalness = 0, normalScale = 1 } = {}) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (background) {
      gl.clearColor(background[0], background[1], background[2], 1);
    } else {
      gl.clearColor(0, 0, 0, 0);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    perspective(proj, Math.PI / 4, canvas.width / canvas.height, 0.1, 100);
    lookAt(view, [0, 0, zoom], [0, 0, 0], [0, 1, 0]);
    rotateY(ry, rotY);
    rotateX(rx, rotX);
    multiply(tmp, ry, rx);
    identity(model);
    multiply(model, tmp, identity(mat4()));
    gl.uniformMatrix4fv(loc.proj, false, proj);
    gl.uniformMatrix4fv(loc.view, false, view);
    gl.uniformMatrix4fv(loc.model, false, model);
    gl.uniform3f(loc.light, 0.6, 0.9, 0.8);
    gl.uniform3f(loc.eye, 0, 0, zoom);
    gl.uniform1f(loc.env, Math.max(0, Math.min(1, env)));
    gl.uniform1f(loc.rough, Math.max(0, Math.min(1, roughness)));
    if (envTexture && useEnvMap) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, envTexture);
      gl.uniform1i(loc.envTex, 2);
      gl.uniform1f(loc.useEnvTex, 1);
      gl.activeTexture(gl.TEXTURE0);
    } else {
      gl.uniform1f(loc.useEnvTex, 0);
    }
    if (normalTexture && useNormalMap) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, normalTexture);
      gl.uniform1i(loc.normalTex, 1);
      gl.uniform1f(loc.useNormal, 1);
      gl.uniform1f(loc.normalScale, Math.max(0, Math.min(4, normalScale)));
      gl.activeTexture(gl.TEXTURE0);
    } else {
      gl.uniform1f(loc.useNormal, 0);
    }
    gl.uniform1f(loc.metal, Math.max(0, Math.min(1, metalness)));
    gl.uniform3f(loc.sky, 0.55, 0.66, 0.95);
    gl.uniform3f(loc.ground, 0.07, 0.06, 0.10);
    const rgb = hexToRgb(color);
    gl.uniform3f(loc.color, rgb[0], rgb[1], rgb[2]);
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.enableVertexAttribArray(loc.pos);
    gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.enableVertexAttribArray(loc.normal);
    gl.vertexAttribPointer(loc.normal, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.enableVertexAttribArray(loc.uv);
    gl.vertexAttribPointer(loc.uv, 2, gl.FLOAT, false, 0, 0);
    if (texture && useTexture) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(loc.tex, 0);
      gl.uniform1f(loc.useTex, 1);
    } else {
      gl.uniform1f(loc.useTex, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, count);
  };

  return { gl, canvas, setMesh, setGeometry, setTexture, setNormalMap, setEnvMap, render };
}

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return [0.49, 0.36, 1];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Bake the current view at document size and hand back a PNG data URL.
export function renderToDataUrl(state, width, height) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(2, Math.round(width));
  cv.height = Math.max(2, Math.round(height));
  const r = createRenderer(cv);
  if (!r) return null;
  if (state.geometry && state.geometry.positions) r.setGeometry(state.geometry.positions, state.geometry.normals, state.geometry.uvs);
  else r.setMesh(state.mesh);
  if (state.textureImage) r.setTexture(state.textureImage);
  if (state.normalImage) r.setNormalMap(state.normalImage);
  if (state.envImage) r.setEnvMap(state.envImage);
  r.render({ rotX: state.rotX, rotY: state.rotY, zoom: state.zoom, color: state.color, background: state.background, env: state.env, roughness: state.roughness, metalness: state.metalness, normalScale: state.normalScale });
  return cv.toDataURL('image/png');
}

// Screen positions of a mesh's vertices under the same matrices the shader uses, so the panel can
// put a draggable handle on each corner and the handle sits exactly on the pixel it belongs to.
export function projectVertices(positions, { rotX = 0.35, rotY = 0.6, zoom = 3.1, width = 520, height = 360 } = {}) {
  const proj = mat4(), view = mat4(), model = mat4(), ry = mat4(), rx = mat4(), tmp = mat4();
  perspective(proj, Math.PI / 4, width / height, 0.1, 100);
  lookAt(view, [0, 0, zoom], [0, 0, 0], [0, 1, 0]);
  rotateY(ry, rotY);
  rotateX(rx, rotX);
  multiply(tmp, ry, rx);
  identity(model);
  multiply(model, tmp, identity(mat4()));
  const mvp = mat4();
  multiply(mvp, proj, multiply(mat4(), view, model));
  const out = [];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
    const cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
    const cz = mvp[2] * x + mvp[6] * y + mvp[10] * z + mvp[14];
    const cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
    const w = Math.abs(cw) < 1e-6 ? 1e-6 : cw;
    out.push({ x: (cx / w * 0.5 + 0.5) * width, y: (1 - (cy / w * 0.5 + 0.5)) * height, z: cz / w, w: cw });
  }
  return out;
}
