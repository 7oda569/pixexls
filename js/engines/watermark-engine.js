// A burned-in watermark for exports: the proof you send a client, not something the project keeps.
// Drawn on the finished canvas, so PNG/JPG/PDF/ZIP all carry the same mark.

export const DEFAULT_WATERMARK = { text: '', opacity: 0.14, size: 0.05, angle: -28 };

export function watermarkEnabled(mark) {
  return !!(mark && String(mark.text || '').trim());
}

// canvas: any 2D canvas already holding the artwork. Returns true when it drew something.
export function drawWatermark(canvas, mark = {}) {
  if (!canvas || !watermarkEnabled(mark)) return false;
  const text = String(mark.text).trim().slice(0, 40);
  const opacity = Math.max(0.02, Math.min(0.6, Number(mark.opacity) || DEFAULT_WATERMARK.opacity));
  const sizeRatio = Math.max(0.03, Math.min(0.2, Number(mark.size) || DEFAULT_WATERMARK.size));
  const angle = ((Number(mark.angle) || DEFAULT_WATERMARK.angle) * Math.PI) / 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const w = canvas.width;
  const h = canvas.height;
  const fontSize = Math.max(10, Math.round(Math.min(w, h) * sizeRatio));
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = mark.color || '#000000';
  ctx.font = `700 ${fontSize}px system-ui, "Segoe UI", Tahoma, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(w / 2, h / 2);
  ctx.rotate(angle);
  // Three passes across the page so the mark covers the design instead of hiding in one corner.
  const span = Math.max(w, h) * 1.4;
  const rows = [-1, 0, 1];
  for (const row of rows) {
    const y = row * fontSize * 3.2;
    const textWidth = ctx.measureText(text).width;
    const step = textWidth + fontSize * 2;
    const count = Math.max(1, Math.ceil(span / step));
    for (let i = 0; i < count; i += 1) {
      const x = (i - (count - 1) / 2) * step;
      ctx.fillText(text, x, y);
    }
  }
  ctx.restore();
  return true;
}
