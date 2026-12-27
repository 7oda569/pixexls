// Shared canvas creation, kept in one place so layers, caches and export agree on sizes.
export function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

export function ensureCanvas(layer) {
  if (!layer.canvas || layer.canvas.width !== layer.w || layer.canvas.height !== layer.h) {
    layer.canvas = makeCanvas(layer.w, layer.h);
    layer.rev = 0;
  }
  return layer.canvas;
}

export function cloneCanvas(src) {
  const out = makeCanvas(src.width, src.height);
  out.getContext('2d').drawImage(src, 0, 0);
  return out;
}
