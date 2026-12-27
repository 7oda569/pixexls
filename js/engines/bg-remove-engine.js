// Background removal, in the browser, no server: flood-select from a tap or from the edges,
// then bake the result into the layer's mask (so it stays reversible).
import { makeCanvas } from './canvas-factory.js';

function floodSelect(data, width, height, seeds, tolerance) {
  const visited = new Uint8Array(width * height);
  const palette = [];
  const refs = new Int32Array(width * height);
  const stack = [];
  const tol = Math.max(0, tolerance);
  const tol2 = tol * tol * 3;

  for (const s of seeds) {
    const x = Math.round(s.x), y = Math.round(s.y);
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    const i = y * width + x;
    if (visited[i]) continue;
    const o = i * 4;
    palette.push([data[o], data[o + 1], data[o + 2]]);
    visited[i] = 1;
    refs[i] = palette.length - 1;
    stack.push(i);
  }

  while (stack.length) {
    const i = stack.pop();
    const ref = palette[refs[i]];
    const x = i % width;
    const y = (i - x) / width;
    for (let k = 0; k < 4; k += 1) {
      const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0);
      const ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const ni = ny * width + nx;
      if (visited[ni]) continue;
      const o = ni * 4;
      if (data[o + 3] < 12) { visited[ni] = 1; refs[ni] = refs[i]; stack.push(ni); continue; }
      const dr = data[o] - ref[0], dg = data[o + 1] - ref[1], db = data[o + 2] - ref[2];
      if (dr * dr + dg * dg + db * db <= tol2) {
        visited[ni] = 1;
        refs[ni] = refs[i];
        stack.push(ni);
      }
    }
  }
  return visited;
}

function edgeSeeds(width, height, step = 4) {
  const seeds = [];
  for (let x = 0; x < width; x += step) { seeds.push({ x, y: 0 }); seeds.push({ x, y: height - 1 }); }
  for (let y = 0; y < height; y += step) { seeds.push({ x: 0, y }); seeds.push({ x: width - 1, y }); }
  return seeds;
}

// Returns a PNG data URL of the region to HIDE (white = remove), already feathered.
export function buildRemovalMask(bitmapCanvas, { mode = 'edges', seed = null, tolerance = 40, feather = 2 } = {}) {
  const w = bitmapCanvas.width, h = bitmapCanvas.height;
  const ctx = bitmapCanvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h);
  const seeds = mode === 'seed' && seed ? [{ x: seed.x, y: seed.y }] : edgeSeeds(w, h);
  const selected = floodSelect(img.data, w, h, seeds, tolerance);
  const mask = makeCanvas(w, h);
  const mctx = mask.getContext('2d');
  const out = mctx.createImageData(w, h);
  for (let i = 0; i < selected.length; i += 1) {
    const v = selected[i] ? 255 : 0;
    const o = i * 4;
    out.data[o] = 255; out.data[o + 1] = 255; out.data[o + 2] = 255;
    out.data[o + 3] = v;
  }
  mctx.putImageData(out, 0, 0);
  if (feather > 0) {
    const soft = makeCanvas(w, h);
    const sctx = soft.getContext('2d');
    if ('filter' in sctx) sctx.filter = `blur(${feather}px)`;
    sctx.drawImage(mask, 0, 0);
    return { dataUrl: soft.toDataURL('image/png'), removed: countSelected(selected) };
  }
  return { dataUrl: mask.toDataURL('image/png'), removed: countSelected(selected) };
}

function countSelected(selected) {
  let n = 0;
  for (let i = 0; i < selected.length; i += 1) if (selected[i]) n += 1;
  return n;
}
