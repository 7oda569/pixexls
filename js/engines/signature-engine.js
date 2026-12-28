// A signature you draw once and stamp onto your exported PDFs. It is a visible mark on the page —
// not a cryptographic signature: that needs a certificate, which is a separate, bigger thing.

const KEY = 'pixexls.signature';

export function readSignature() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || !raw.dataUrl) return null;
    return { dataUrl: raw.dataUrl, name: raw.name || '', updatedAt: raw.updatedAt || null };
  } catch {
    return null;
  }
}

export function saveSignature({ dataUrl, name = '' }) {
  if (!dataUrl) return { ok: false, reason: 'empty' };
  const record = { dataUrl, name: String(name || '').slice(0, 60), updatedAt: new Date().toISOString() };
  try { localStorage.setItem(KEY, JSON.stringify(record)); } catch { return { ok: false, reason: 'storage' }; }
  return { ok: true, signature: record };
}

export function clearSignature() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  return true;
}

// Turn the strokes from the pad into a tight image: find the ink, crop to it with a small margin,
// so the signature sits on the page at a sensible size instead of inside a mostly empty box.
export function trimToInk(canvas, margin = 8) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return { ok: false, reason: 'noInk' };
  const x0 = Math.max(0, minX - margin);
  const y0 = Math.max(0, minY - margin);
  const w = Math.min(width - x0, maxX - minX + 1 + margin * 2);
  const h = Math.min(height - y0, maxY - minY + 1 + margin * 2);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d').drawImage(canvas, x0, y0, w, h, 0, 0, w, h);
  return { ok: true, canvas: out, width: w, height: h };
}

export function strokesToCanvas(strokes, width = 520, height = 200, color = '#111111', lineWidth = 3) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const stroke of strokes || []) {
    if (!stroke || stroke.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(stroke[0].x, stroke[0].y);
    for (let i = 1; i < stroke.length; i += 1) ctx.lineTo(stroke[i].x, stroke[i].y);
    ctx.stroke();
  }
  return canvas;
}

export const CORNERS = ['bottom-right', 'bottom-left', 'top-right', 'top-left'];

// Where the signature lands, in the canvas's own pixels. A fifth of the page width is wide enough
// to read and small enough not to cover the artwork.
export function stampBox(canvasWidth, canvasHeight, corner = 'bottom-right', ratio = 0.22, pad = 0.05) {
  const w = Math.round(canvasWidth * Math.max(0.08, Math.min(0.5, ratio)));
  const h = Math.round(w * 0.38);
  const px = Math.round(canvasWidth * pad);
  const py = Math.round(canvasHeight * pad);
  const right = canvasWidth - px - w;
  const bottom = canvasHeight - py - h;
  const left = px;
  const top = py;
  switch (corner) {
    case 'bottom-left': return { x: left, y: bottom, w, h };
    case 'top-right': return { x: right, y: top, w, h };
    case 'top-left': return { x: left, y: top, w, h };
    default: return { x: right, y: bottom, w, h };
  }
}

// A free spot on the page, in fractions of its width and height, clamped so the signature never
// hangs off the edge.
export function placeBox(canvasWidth, canvasHeight, { x = 0.7, y = 0.8, ratio = 0.22 } = {}) {
  const w = Math.round(canvasWidth * Math.max(0.08, Math.min(0.5, ratio)));
  const h = Math.round(w * 0.38);
  const maxX = Math.max(0, canvasWidth - w);
  const maxY = Math.max(0, canvasHeight - h);
  const px = Math.min(maxX, Math.max(0, Math.round((Number(x) || 0) * canvasWidth)));
  const py = Math.min(maxY, Math.max(0, Math.round((Number(y) || 0) * canvasHeight)));
  return { x: px, y: py, w, h };
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Draw the signature (and the name plus date under it) onto a page canvas. Returns false when the
// image will not decode, so the caller can decide to export without it instead of failing.
export async function stampSignature(canvas, signature, { corner = 'bottom-right', ratio = 0.22, name = '', date = null, x = null, y = null } = {}) {
  if (!canvas || !signature || !signature.dataUrl) return false;
  const img = await loadImage(signature.dataUrl);
  if (!img) return false;
  const ctx = canvas.getContext('2d');
  // A dragged position wins over the corner; both end up as the same box.
  const box = (x != null && y != null)
    ? placeBox(canvas.width, canvas.height, { x, y, ratio })
    : stampBox(canvas.width, canvas.height, corner, ratio);
  const scale = Math.min(box.w / img.width, box.h / img.height);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const drawX = box.x + Math.round((box.w - w) / 2);
  const drawY = box.y;
  ctx.save();
  ctx.drawImage(img, drawX, drawY, w, h);
  const label = [name, date].filter(Boolean).join(' · ');
  if (label) {
    const size = Math.max(9, Math.round(canvas.width * 0.012));
    ctx.fillStyle = 'rgba(17,17,17,0.82)';
    ctx.font = `${size}px system-ui, sans-serif`;
    const onLeft = (x != null && y != null) ? false : corner.includes('left');
    ctx.textAlign = onLeft ? 'left' : 'right';
    const tx = onLeft ? box.x : box.x + box.w;
    ctx.fillText(label, tx, drawY + h + size * 1.3);
  }
  ctx.restore();
  return true;
}
