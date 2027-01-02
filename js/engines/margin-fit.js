// Margin fitting (Mahmoud's decision, 2 Jan 2027): the provider ignores composition tokens — asked for a
// 20% margin and the picture came back with 0% — so the editor fits the frame itself, after generation,
// and says in the panel that the app did it and not the model.
//
// This module is geometry only: it reads pixels and returns a plan. The canvas work happens in the sheet,
// so the maths can be tested in node without a browser.
//
// How the subject is found, written down so it can be checked:
//   background  the median colour of a two-pixel ring around the frame
//   subject     every pixel whose distance from that background colour is over `tol` (0–441 RGB units)
//   box         the tight rectangle around those pixels
//   margins     the four gaps between the box and the frame, as a share of the frame, in percent
// What it cannot do: a picture whose subject touches the background everywhere (a white product on white)
// has no box, and the function says so instead of inventing one.

const dist = (r1, g1, b1, r2, g2, b2) => Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);

export function background(img) {
  const { data, width, height } = img || {};
  if (!data || !width || !height) return null;
  const ring = [];
  const push = (x, y) => { const i = (y * width + x) * 4; if (data[i + 3] > 0) ring.push([data[i], data[i + 1], data[i + 2]]); };
  for (let x = 0; x < width; x += 1) { push(x, 0); push(x, 1); push(x, height - 2); push(x, height - 1); }
  for (let y = 0; y < height; y += 1) { push(0, y); push(1, y); push(width - 2, y); push(width - 1, y); }
  if (!ring.length) return null;
  const median = (k) => { const s = ring.map((p) => p[k]).sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  return { r: median(0), g: median(1), b: median(2), samples: ring.length };
}

export function subjectBox(img, { tol = 34 } = {}) {
  const { data, width, height } = img || {};
  const bg = background(img);
  if (!bg) return null;
  let x0 = width; let y0 = height; let x1 = -1; let y1 = -1; let count = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      if (dist(data[i], data[i + 1], data[i + 2], bg.r, bg.g, bg.b) <= tol) continue;
      count += 1;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0 || count === 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, pixels: count, coverage: Math.round((count / (width * height)) * 100) };
}

// The four margins as they are now, in percent of the frame — the number the panel shows before fitting.
export function measureMargins(img) {
  const { width, height } = img || {};
  const box = subjectBox(img);
  if (!box) return { ok: false, reason: 'noSubject', message_ar: 'مفيش موضوع مفصول عن الخلفية في الصورة دي — مش قادر أقيس هامش.' };
  return {
    ok: true,
    box,
    margins: {
      left: Math.round((box.x / width) * 100),
      right: Math.round(((width - (box.x + box.w)) / width) * 100),
      top: Math.round((box.y / height) * 100),
      bottom: Math.round(((height - (box.y + box.h)) / height) * 100)
    }
  };
}

// The plan: scale the picture so the subject takes (100 − 2·percent)% of the frame, and shift it so the
// subject lands centred. The canvas keeps the frame's size, so the export dimensions do not change.
export function fitPlan(img, { percent = 20 } = {}) {
  const { width, height } = img || {};
  const measured = measureMargins(img);
  if (!measured.ok) return measured;
  const p = Math.max(0, Math.min(45, Number(percent) || 0));
  if (p === 0) {
    return { ok: true, changed: false, percent: 0, scale: 1, dx: 0, dy: 0, width, height, bg: background(img), before: measured.margins, after: measured.margins };
  }
  const target = (100 - 2 * p) / 100; // the share of the frame the subject should fill
  // Scale so the *larger* relative side fits: a wide subject and a tall subject both end up inside.
  const byW = (target * width) / measured.box.w;
  const byH = (target * height) / measured.box.h;
  const scale = Math.min(byW, byH);
  // Where the box centre must go, and therefore where the picture's own origin must go.
  const boxCx = measured.box.x + measured.box.w / 2;
  const boxCy = measured.box.y + measured.box.h / 2;
  const dx = width / 2 - boxCx * scale;
  const dy = height / 2 - boxCy * scale;
  const after = {
    left: Math.max(0, Math.round(((width / 2 - (measured.box.w * scale) / 2) / width) * 100)),
    right: Math.max(0, Math.round(((width / 2 - (measured.box.w * scale) / 2) / width) * 100)),
    top: Math.max(0, Math.round(((height / 2 - (measured.box.h * scale) / 2) / height) * 100)),
    bottom: Math.max(0, Math.round(((height / 2 - (measured.box.h * scale) / 2) / height) * 100))
  };
  return { ok: true, changed: true, percent: p, scale, dx, dy, width, height, bg: background(img), before: measured.margins, after };
}

// One sentence the panel can print verbatim: what the app did, with both ends of the number.
export function fitSummary(plan) {
  if (!plan || !plan.ok) return plan && plan.message_ar ? plan.message_ar : '';
  if (!plan.changed) return 'الهامش ٠٪ — الكادر زي ما الموديل طلعه.';
  const side = (k) => plan.before[k];
  const dir = plan.scale < 1 ? 'اتصغّرت' : plan.scale > 1 ? 'اتكبّرت' : 'فضلت زي ما هي';
  return `الكادر اتظبط هنا، مش الموديل — الهامش قبل ${side('left')}٪ وبعد ${plan.after.left}٪ · الصورة ${dir} لـ${Math.round(plan.scale * 100)}٪ من مقاسها.`;
}
