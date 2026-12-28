// Path Engine — vector paths made of nodes with bezier handles.
// Paths render like any other layer, stay editable node by node, and export as real SVG paths.
import { makeCanvas } from './canvas-factory.js';

export function makeNode(x, y, opts = {}) {
  return {
    x, y,
    inX: opts.inX ?? 0, inY: opts.inY ?? 0,
    outX: opts.outX ?? 0, outY: opts.outY ?? 0,
    smooth: opts.smooth !== false
  };
}

function addContour(path, nodes, closed) {
  if (!nodes || !nodes.length) return;
  path.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < nodes.length; i += 1) {
    const a = nodes[i - 1];
    const b = nodes[i];
    path.bezierCurveTo(a.x + a.outX, a.y + a.outY, b.x + b.inX, b.y + b.inY, b.x, b.y);
  }
  if (closed && nodes.length > 2) {
    const a = nodes[nodes.length - 1];
    const b = nodes[0];
    path.bezierCurveTo(a.x + a.outX, a.y + a.outY, b.x + b.inX, b.y + b.inY, b.x, b.y);
    path.closePath();
  }
}

export function pathToPath2D(layer) {
  const path = new Path2D();
  const nodes = layer.nodes || [];
  if (!nodes.length) return path;
  addContour(path, nodes, layer.closed);
  // A boolean result can carry holes: every extra contour is its own subpath.
  for (const extra of layer.subPaths || []) addContour(path, extra, true);
  return path;
}

export function drawPathLayer(ctx, layer) {
  const path = pathToPath2D(layer);
  ctx.save();
  if (layer.fillEnabled !== false) {
    ctx.fillStyle = layer.fill;
    ctx.fill(path);
  }
  if (layer.strokeWidth > 0) {
    ctx.strokeStyle = layer.stroke;
    ctx.lineWidth = layer.strokeWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke(path);
  }
  ctx.restore();
}

export function renderPathLayer(layer) {
  const key = JSON.stringify([layer.nodes, layer.subPaths, layer.closed, layer.fill, layer.stroke, layer.strokeWidth, layer.fillEnabled, layer.w, layer.h]);
  if (layer._pathKey === key && layer._pathCanvas) return layer._pathCanvas;
  const canvas = makeCanvas(layer.w, layer.h);
  drawPathLayer(canvas.getContext('2d'), layer);
  layer._pathKey = key;
  layer._pathCanvas = canvas;
  return canvas;
}

function contourToD(nodes, closed) {
  const r = (n) => Math.round(n * 100) / 100;
  let d = `M ${r(nodes[0].x)} ${r(nodes[0].y)}`;
  for (let i = 1; i < nodes.length; i += 1) {
    const a = nodes[i - 1];
    const b = nodes[i];
    d += ` C ${r(a.x + a.outX)} ${r(a.y + a.outY)} ${r(b.x + b.inX)} ${r(b.y + b.inY)} ${r(b.x)} ${r(b.y)}`;
  }
  if (closed && nodes.length > 2) {
    const a = nodes[nodes.length - 1];
    const b = nodes[0];
    d += ` C ${r(a.x + a.outX)} ${r(a.y + a.outY)} ${r(b.x + b.inX)} ${r(b.y + b.inY)} ${r(b.x)} ${r(b.y)} Z`;
  }
  return d;
}

export function pathToSvgD(layer) {
  const nodes = layer.nodes || [];
  if (!nodes.length) return '';
  let d = contourToD(nodes, layer.closed);
  for (const extra of layer.subPaths || []) d += ' ' + contourToD(extra, true);
  return d;
}

export function nodeHitTest(layer, point, tolerance) {
  const nodes = layer.nodes || [];
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const n = nodes[i];
    if (Math.hypot(n.x - point.x, n.y - point.y) <= tolerance) return { index: i, handle: 'node' };
    if (Math.hypot(n.x + n.outX - point.x, n.y + n.outY - point.y) <= tolerance) return { index: i, handle: 'out' };
    if (Math.hypot(n.x + n.inX - point.x, n.y + n.inY - point.y) <= tolerance) return { index: i, handle: 'in' };
  }
  return null;
}
