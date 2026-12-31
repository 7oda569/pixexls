// Effects Engine — non-destructive layer styles: drop shadow, outline, outer glow.
// Effects are baked into the layer bitmap at render time, so exports get them too.
import { makeCanvas } from './canvas-factory.js';

export const EFFECT_DEFAULTS = {
  shadow: { on: false, color: '#000000', blur: 18, dx: 0, dy: 12, opacity: 0.55 },
  stroke: { on: false, color: '#ffffff', width: 6 },
  glow: { on: false, color: '#e8b464', blur: 22, opacity: 0.8 }
};

export function defaultEffects() {
  return {
    shadow: { ...EFFECT_DEFAULTS.shadow },
    stroke: { ...EFFECT_DEFAULTS.stroke },
    glow: { ...EFFECT_DEFAULTS.glow },
    overlay: { on: false, color: '#e8b464', opacity: 1 },
    gradientOverlay: { on: false, from: '#ffffff', to: '#000000', angle: 90, opacity: 1 },
    innerShadow: { on: false, color: '#000000', blur: 12, dx: 4, dy: 4, opacity: 0.7 }
  };
}

export function hasEffects(layer) {
  const e = layer && layer.effects;
  if (!e) return false;
  return Boolean(
    (e.shadow && e.shadow.on) || (e.stroke && e.stroke.on) || (e.glow && e.glow.on) ||
    (e.overlay && e.overlay.on) || (e.gradientOverlay && e.gradientOverlay.on) || (e.innerShadow && e.innerShadow.on)
  );
}

// How much room the effects need outside the layer box.
export function effectsPad(layer) {
  const e = layer && layer.effects;
  if (!e) return 0;
  let pad = 0;
  if (e.shadow?.on) {
    pad = Math.max(pad, Math.abs(Number(e.shadow.blur) || 0) * 2 + Math.abs(Number(e.shadow.dx) || 0),
      Math.abs(Number(e.shadow.blur) || 0) * 2 + Math.abs(Number(e.shadow.dy) || 0));
  }
  if (e.stroke?.on) pad = Math.max(pad, (Number(e.stroke.width) || 0) + 2);
  if (e.glow?.on) pad = Math.max(pad, (Number(e.glow.blur) || 0) * 2);
  // Overlays and the inner shadow stay inside the layer, but the compositing step still needs a canvas
  // one pixel bigger than the source; without it applyEffects returns the layer untouched.
  if (pad === 0 && (e.overlay?.on || e.gradientOverlay?.on || e.innerShadow?.on)) pad = 2;
  return Math.min(400, Math.ceil(pad));
}

// A solid silhouette of the layer's alpha, already placed inside a padded canvas
// so a blur has room to spread instead of being cut off at the edge.
function silhouettePadded(src, color, pad, w, h) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.drawImage(src, pad, pad);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  return c;
}

// Soft blur by repeated downscale/upscale — works everywhere, no ctx.filter needed.
export function blurCanvas(src, radius) {
  const r = Math.max(0, Math.round(Number(radius) || 0));
  if (r < 1) return src;
  const factor = Math.max(2, Math.round(r / 1.4));
  let cur = src;
  for (let pass = 0; pass < 2; pass += 1) {
    const sw = Math.max(1, Math.round(cur.width / factor));
    const sh = Math.max(1, Math.round(cur.height / factor));
    const small = makeCanvas(sw, sh);
    const sctx = small.getContext('2d');
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(cur, 0, 0, sw, sh);
    const back = makeCanvas(cur.width, cur.height);
    const bctx = back.getContext('2d');
    bctx.imageSmoothingEnabled = true;
    bctx.imageSmoothingQuality = 'high';
    bctx.drawImage(small, 0, 0, cur.width, cur.height);
    cur = back;
  }
  return cur;
}

// Outline: stamp the silhouette around a circle, then punch the layer itself out.
function outlinePadded(src, color, width, pad, w, h) {
  const ring = Math.max(1, Number(width) || 1);
  const sil = silhouettePadded(src, color, pad, w, h);
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const steps = 36;
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    ctx.drawImage(sil, Math.cos(a) * ring, Math.sin(a) * ring);
  }
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(src, pad, pad);
  return c;
}

// Returns a canvas that is the layer plus its effects, or the input when there are none.
export function applyEffects(layer, src) {
  if (!src || !hasEffects(layer)) return src;
  const pad = effectsPad(layer);
  if (pad <= 0) return src;
  const e = layer.effects;
  const w = src.width + pad * 2;
  const h = src.height + pad * 2;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');

  if (e.shadow?.on) {
    const sil = blurCanvas(silhouettePadded(src, e.shadow.color || '#000000', pad, w, h), e.shadow.blur);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, Number(e.shadow.opacity) ?? 0.55));
    ctx.drawImage(sil, Number(e.shadow.dx) || 0, Number(e.shadow.dy) || 0);
    ctx.restore();
  }
  if (e.glow?.on) {
    const sil = blurCanvas(silhouettePadded(src, e.glow.color || '#e8b464', pad, w, h), e.glow.blur);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, Number(e.glow.opacity) ?? 0.8));
    ctx.drawImage(sil, 0, 0);
    ctx.restore();
  }
  if (e.stroke?.on) {
    ctx.drawImage(outlinePadded(src, e.stroke.color || '#ffffff', e.stroke.width, pad, w, h), 0, 0);
  }
  ctx.drawImage(src, pad, pad);
  // Overlays sit on top of the layer's own pixels, inside its silhouette — a colour or a gradient
  // recolours the shape without touching what it was made of.
  if (e.overlay?.on) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, Number(e.overlay.opacity) ?? 1));
    ctx.drawImage(silhouettePadded(src, e.overlay.color || '#e8b464', pad, w, h), 0, 0);
    ctx.restore();
  }
  if (e.gradientOverlay?.on) {
    const g = makeCanvas(w, h);
    const gx = g.getContext('2d');
    const angle = ((Number(e.gradientOverlay.angle) || 0) * Math.PI) / 180;
    const cx = w / 2, cy = h / 2;
    const half = Math.max(w, h) / 2;
    const dx = Math.cos(angle) * half, dy = Math.sin(angle) * half;
    const grad = gx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    grad.addColorStop(0, e.gradientOverlay.from || '#ffffff');
    grad.addColorStop(1, e.gradientOverlay.to || '#000000');
    gx.fillStyle = grad;
    gx.fillRect(0, 0, w, h);
    gx.globalCompositeOperation = 'destination-in';
    gx.drawImage(silhouettePadded(src, '#000000', pad, w, h), 0, 0);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, Number(e.gradientOverlay.opacity) ?? 1));
    ctx.drawImage(g, 0, 0);
    ctx.restore();
  }
  // Inner shadow: the silhouette minus a blurred, offset copy of itself, painted only inside the layer.
  if (e.innerShadow?.on) {
    const sil = silhouettePadded(src, e.innerShadow.color || '#000000', pad, w, h);
    const cut = makeCanvas(w, h);
    const cc = cut.getContext('2d');
    cc.drawImage(sil, 0, 0);
    cc.globalCompositeOperation = 'destination-out';
    cc.drawImage(blurCanvas(silhouettePadded(src, '#000000', pad, w, h), e.innerShadow.blur), Number(e.innerShadow.dx) || 0, Number(e.innerShadow.dy) || 0);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = Math.max(0, Math.min(1, Number(e.innerShadow.opacity) ?? 0.7));
    ctx.drawImage(cut, 0, 0);
    ctx.restore();
  }
  out._effectsPad = pad;
  return out;
}
