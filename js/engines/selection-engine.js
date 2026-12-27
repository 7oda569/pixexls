// Selection Engine — rectangle + freehand lasso, stored as a Path2D in document space.
export class SelectionEngine {
  constructor() {
    this.active = false;
    this.mode = null;      // 'rect' | 'lasso'
    this.path = null;      // Path2D
    this.start = null;
    this.points = [];
    this.bounds = null;
    this.inverted = false;
    this.rev = 0;
  }

  begin(mode, point, combine = 'new') {
    this.active = true;
    this.mode = mode;
    this.combine = combine;
    this.previous = this.path && combine !== 'new' ? this.path : null;
    this.start = { ...point };
    this.points = [{ ...point }];
    this.rev += 1;
  }

  update(point) {
    if (!this.active) return;
    this.points.push({ ...point });
    this.rev += 1;
  }

  finish() {
    if (!this.active) return false;
    const pts = this.points;
    if (this.mode === 'rect' && pts.length >= 2) {
      const x0 = pts[0].x, y0 = pts[0].y;
      const last = pts[pts.length - 1];
      const w = Math.abs(last.x - x0), h = Math.abs(last.y - y0);
      if (w < 2 || h < 2) { this.clear(); return false; }
      const p = new Path2D();
      p.rect(Math.min(x0, last.x), Math.min(y0, last.y), w, h);
      this.path = this.merge(p);
      this.bounds = {
        x: Math.min(x0, last.x), y: Math.min(y0, last.y),
        w, h
      };
      return true;
    }
    if (this.mode === 'lasso' && pts.length >= 3) {
      const p = new Path2D();
      p.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) p.lineTo(pts[i].x, pts[i].y);
      p.closePath();
      this.path = this.merge(p);
      const xs = pts.map((pt) => pt.x), ys = pts.map((pt) => pt.y);
      this.bounds = {
        x: Math.min(...xs), y: Math.min(...ys),
        w: Math.max(...xs) - Math.min(...xs),
        h: Math.max(...ys) - Math.min(...ys)
      };
      return true;
    }
    this.clear();
    return false;
  }

  // add keeps both shapes; subtract appends the new shape and the clip uses even-odd.
  merge(shapePath) {
    if (!this.previous) return shapePath;
    const combined = new Path2D();
    combined.addPath(this.previous);
    combined.addPath(shapePath);
    return combined;
  }

  selectAll(doc) {
    const p = new Path2D();
    p.rect(0, 0, doc.width, doc.height);
    this.path = p;
    this.active = true;
    this.mode = 'all';
    this.points = [];
    this.rev += 1;
    return true;
  }

  clear() {
    this.bounds = null;
    this.inverted = false;
    this.active = false;
    this.mode = null;
    this.path = null;
    this.points = [];
    this.start = null;
    this.rev += 1;
  }

  // Draw marching ants for the in-progress or committed selection.
  drawOverlay(ctx, zoom) {
    if (!this.active && !this.points.length) return;
    ctx.save();
    if (this.inverted && this.docW) {
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.lineWidth = 1 / Math.max(0.2, zoom);
      ctx.strokeRect(0, 0, this.docW, this.docH);
    }
    ctx.lineWidth = 1 / Math.max(0.2, zoom);
    ctx.setLineDash([6 / zoom, 4 / zoom]);
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.shadowColor = 'rgba(0,0,0,.8)';
    ctx.shadowBlur = 2;
    if (this.path) {
      ctx.stroke(this.path);
    } else if (this.points.length) {
      ctx.beginPath();
      ctx.moveTo(this.points[0].x, this.points[0].y);
      for (let i = 1; i < this.points.length; i += 1) ctx.lineTo(this.points[i].x, this.points[i].y);
      if (this.mode === 'rect' && this.points.length > 1) ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }
}
