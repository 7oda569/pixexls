// Shape Engine — rectangles (with radius), ellipses and lines, drawn from layer parameters.
import { makeCanvas } from './canvas-factory.js';

function roundedRect(ctx, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(rr, 0);
  ctx.lineTo(w - rr, 0);
  ctx.quadraticCurveTo(w, 0, w, rr);
  ctx.lineTo(w, h - rr);
  ctx.quadraticCurveTo(w, h, w - rr, h);
  ctx.lineTo(rr, h);
  ctx.quadraticCurveTo(0, h, 0, h - rr);
  ctx.lineTo(0, rr);
  ctx.quadraticCurveTo(0, 0, rr, 0);
  ctx.closePath();
}

// Real gradient fills: layer.gradient = { type: 'linear'|'radial', from, to, angle }
export function gradientStyle(ctx, layer, w, h) {
  const g = layer.gradient;
  if (!g || !g.from || !g.to) return null;
  let style;
  if (g.type === 'radial') {
    const r = Math.max(w, h) / 2;
    style = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, r);
  } else {
    const a = ((g.angle ?? 0) * Math.PI) / 180;
    const cx = w / 2, cy = h / 2;
    const len = Math.abs(w * Math.cos(a)) / 2 + Math.abs(h * Math.sin(a)) / 2;
    style = ctx.createLinearGradient(cx - Math.cos(a) * len, cy - Math.sin(a) * len,
      cx + Math.cos(a) * len, cy + Math.sin(a) * len);
  }
  style.addColorStop(0, g.from);
  style.addColorStop(1, g.to);
  return style;
}

export function drawShapeLayer(ctx, layer) {
  const w = layer.w, h = layer.h;
  ctx.save();
  ctx.fillStyle = gradientStyle(ctx, layer, w, h) || layer.fill;
  ctx.strokeStyle = layer.stroke;
  ctx.lineWidth = layer.strokeWidth || 0;
  ctx.lineJoin = 'round';
  if (layer.shape === 'line') {
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.lineWidth = Math.max(1, layer.strokeWidth || 4);
    ctx.strokeStyle = layer.fill;
    ctx.stroke();
  } else if (layer.shape === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, Math.max(1, w / 2 - ctx.lineWidth / 2), Math.max(1, h / 2 - ctx.lineWidth / 2), 0, 0, Math.PI * 2);
    ctx.fill();
    if (layer.strokeWidth > 0) ctx.stroke();
  } else {
    roundedRect(ctx, w, h, layer.radius || 0);
    ctx.fill();
    if (layer.strokeWidth > 0) ctx.stroke();
  }
  ctx.restore();
}

export function renderShapeLayer(layer) {
  const key = JSON.stringify([layer.shape, layer.fill, layer.stroke, layer.strokeWidth, layer.radius, layer.w, layer.h, layer.gradient || null]);
  if (layer._shapeKey === key && layer._shapeCanvas && typeof layer._shapeCanvas.getContext === 'function') return layer._shapeCanvas;
  const canvas = makeCanvas(layer.w, layer.h);
  drawShapeLayer(canvas.getContext('2d'), layer);
  layer._shapeKey = key;
  layer._shapeCanvas = canvas;
  return canvas;
}
