// Charts and tables (req. 67) — a design needs a number sometimes, and going out to another app to
// draw one is where the work stops. The data is kept on the layer, so a chart is re-editable instead
// of being a picture of a chart. Everything is drawn locally: no library, no network, no key.

export const CHART_TYPES = [
  { id: 'bar', ar: 'أعمدة', en: 'Bars' },
  { id: 'line', ar: 'خط', en: 'Line' },
  { id: 'pie', ar: 'دائري', en: 'Pie' },
  { id: 'table', ar: 'جدول', en: 'Table' }
];

// "يناير 12" / "12" / "12.5" per line, or "label,value" — the tolerant parse a person expects when
// they paste from a spreadsheet.
// A line that cannot be read is never dropped in silence: it comes back in `skipped` with its own
// text, so the panel can say «٢ صف اتخطى» and keep the line in the box for the person to fix.
export function parseRowsReport(text) {
  const rows = [];
  const skipped = [];
  const lines = String(text || '').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/[,\t;]/).map((p) => p.trim()).filter((p) => p !== '');
    if (!parts.length) continue;
    // A cell with no digits at all is text, not a zero: "مفيش أرقام هنا" must not become a bar.
    const digits = (cell) => {
      const clean = String(cell).replace(/[^\d.-]/g, '');
      return clean === '' || clean === '-' || clean === '.' ? null : Number(clean);
    };
    const value = digits(parts[parts.length - 1]);
    if (value === null || !Number.isFinite(value)) {
      skipped.push({ line, reason: 'noNumber' });
      continue;
    }
    rows.push(parts.length === 1
      ? { label: '', value }
      : { label: parts.slice(0, -1).join(' '), value });
  }
  return { rows, skipped };
}

export function parseRows(text) {
  return parseRowsReport(text).rows;
}

export function normaliseRows(rows) {
  return (rows || []).filter((r) => r && Number.isFinite(Number(r.value))).map((r) => ({
    label: String(r.label || '').slice(0, 40),
    value: Number(r.value)
  }));
}

const FONT = '600 %spx Cairo, "Noto Kufi Arabic", system-ui, sans-serif';

function paletteOf(colors) {
  const base = Array.isArray(colors) && colors.length ? colors : ['#7c3aed', '#e8b464', '#4c6a8a', '#e2635a', '#7bbf6a', '#a78bfa'];
  return base;
}

// Draws on a canvas of the given size and returns it. Pure: same input, same picture.
export function renderChart({ type = 'bar', rows = [], width = 900, height = 560, colors = [], title = '', dark = true } = {}) {
  const data = normaliseRows(rows);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(120, Math.round(width));
  canvas.height = Math.max(80, Math.round(height));
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = dark ? '#12100f' : '#ffffff';
  ctx.fillRect(0, 0, W, H);
  const ink = dark ? '#f4efe8' : '#1d1a17';
  const muted = dark ? '#a89a8b' : '#5d5449';
  const grid = dark ? '#332c26' : '#d8d0c2';
  const pal = paletteOf(colors);
  const pad = Math.round(Math.min(W, H) * 0.08);
  const titleSize = Math.round(H * 0.055);
  let top = pad;

  if (title) {
    ctx.fillStyle = ink;
    ctx.font = FONT.replace('%s', titleSize);
    ctx.fillText(String(title).slice(0, 60), W - pad, top + titleSize);
    top += Math.round(titleSize * 1.6);
  }

  if (!data.length) {
    ctx.fillStyle = muted;
    ctx.font = FONT.replace('%s', Math.round(H * 0.05));
    ctx.fillText('مفيش بيانات', W - pad, H / 2);
    return canvas;
  }

  const max = Math.max(...data.map((d) => d.value), 0) || 1;
  const plotW = W - pad * 2;
  const plotH = H - top - pad;

  if (type === 'bar') {
    const n = data.length;
    const gap = plotW / n * 0.25;
    const bw = (plotW - gap * (n - 1)) / n;
    ctx.strokeStyle = grid;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const y = top + (plotH / 4) * i;
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();
    }
    data.forEach((d, i) => {
      const h = Math.max(2, (d.value / max) * plotH);
      const x = W - pad - (bw + gap) * (i + 1) + gap;
      ctx.fillStyle = pal[i % pal.length];
      ctx.fillRect(x, top + plotH - h, bw, h);
      ctx.fillStyle = ink;
      ctx.font = FONT.replace('%s', Math.round(H * 0.035));
      ctx.textAlign = 'center';
      ctx.fillText(String(d.value), x + bw / 2, top + plotH - h - 8);
      if (d.label) {
        ctx.fillStyle = muted;
        ctx.fillText(d.label.slice(0, 10), x + bw / 2, H - pad / 2);
      }
      ctx.textAlign = 'right';
    });
  } else if (type === 'line') {
    const step = data.length > 1 ? plotW / (data.length - 1) : plotW;
    ctx.strokeStyle = pal[0];
    ctx.lineWidth = Math.max(2, W * 0.006);
    ctx.beginPath();
    data.forEach((d, i) => {
      const x = W - pad - step * i;
      const y = top + plotH - (d.value / max) * plotH;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    data.forEach((d, i) => {
      const x = W - pad - step * i;
      const y = top + plotH - (d.value / max) * plotH;
      ctx.fillStyle = pal[1 % pal.length];
      ctx.beginPath(); ctx.arc(x, y, Math.max(3, W * 0.008), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ink;
      ctx.font = FONT.replace('%s', Math.round(H * 0.035));
      ctx.textAlign = 'center';
      ctx.fillText(String(d.value), x, y - 14);
      ctx.textAlign = 'right';
    });
  } else if (type === 'pie') {
    const total = data.reduce((s, d) => s + Math.max(0, d.value), 0) || 1;
    const cx = W / 2;
    const cy = top + plotH / 2;
    const r = Math.min(plotW, plotH) / 2 * 0.9;
    let start = -Math.PI / 2;
    data.forEach((d, i) => {
      const angle = (Math.max(0, d.value) / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, start + angle);
      ctx.closePath();
      ctx.fillStyle = pal[i % pal.length];
      ctx.fill();
      start += angle;
    });
    // A legend, because a pie without labels is decoration.
    let ly = top + 6;
    data.slice(0, 6).forEach((d, i) => {
      ctx.fillStyle = pal[i % pal.length];
      ctx.fillRect(W - pad - 12, ly, 12, 12);
      ctx.fillStyle = muted;
      ctx.font = FONT.replace('%s', Math.round(H * 0.035));
      ctx.fillText(`${d.label || i + 1} · ${Math.round((d.value / total) * 100)}%`, W - pad - 20, ly + 11);
      ly += Math.round(H * 0.06);
    });
  } else {
    const rowH = Math.min(plotH / (data.length + 1), H * 0.12);
    ctx.font = FONT.replace('%s', Math.round(H * 0.04));
    data.forEach((d, i) => {
      const y = top + rowH * i;
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(pad, y, plotW, rowH);
      ctx.fillStyle = ink;
      ctx.fillText(d.label || `صف ${i + 1}`, W - pad - 10, y + rowH * 0.65);
      ctx.textAlign = 'left';
      ctx.fillStyle = pal[i % pal.length];
      ctx.fillText(String(d.value), pad + 10, y + rowH * 0.65);
      ctx.textAlign = 'right';
    });
  }
  return canvas;
}

export function chartDataUrl(spec) {
  return renderChart(spec).toDataURL('image/png');
}
