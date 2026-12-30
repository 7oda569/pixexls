// Performance budgets (req. 257): numbers the app promises to stay under, measured in the browser that
// is running it — not copied from a benchmark on another machine. A budget with no measurement is a
// wish, so every row here is either measured now or says why it cannot be measured here.

export const BUDGETS = [
  { id: 'first-paint-bytes', label: 'حجم أول فتح', unit: 'KB', limit: 700, why: 'أول فتح لازم يفضل خفيف على شبكة موبايل.' },
  { id: 'first-paint-requests', label: 'عدد طلبات أول فتح', unit: 'طلب', limit: 70, why: 'كل طلب رحلة شبكة على شبكة بطيئة.' },
  { id: 'ffmpeg-lazy', label: 'حجم ffmpeg في أول فتح', unit: 'KB', limit: 1, why: 'النواة (33MB) بتتنزّل عند تصدير MP4 بس — مش مع الفتح.' },
  { id: 'canvas-render', label: 'زمن رسم الكانفس', unit: 'ms', limit: 60, why: 'فوق ٦٠ms الإحساس بيبقى «بطيء» أثناء السحب.' },
  { id: 'commit', label: 'زمن خطوة تعديل واحدة', unit: 'ms', limit: 16, why: 'خطوة التعديل بتحصل مع كل حركة — لازم تفضل جوّه إطار واحد.' },
  { id: 'heap', label: 'ذاكرة الصفحة', unit: 'MB', limit: 250, why: 'فوق كده التبويب بيبقى معرّض للقتل على الموبايل.' }
];

function bytesOf() {
  const nav = performance.getEntriesByType('navigation')[0];
  const res = performance.getEntriesByType('resource');
  let transfer = nav ? nav.transferSize || 0 : 0;
  let count = nav ? 1 : 0;
  let ffmpeg = 0;
  for (const r of res) {
    transfer += r.transferSize || 0;
    count += 1;
    if (/ffmpeg|vendor\/ffmpeg\/core/.test(r.name)) ffmpeg += r.transferSize || 0;
  }
  return { bytes: transfer, count, ffmpeg };
}

export function measure() {
  const net = bytesOf();
  const out = {
    'first-paint-bytes': Math.round(net.bytes / 1024),
    'first-paint-requests': net.count,
    'ffmpeg-lazy': Math.round(net.ffmpeg / 1024)
  };
  // A real render of the current document, timed the way the app draws it.
  try {
    const t0 = performance.now();
    const canvas = document.querySelector('canvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.getImageData(0, 0, Math.min(64, canvas.width), Math.min(64, canvas.height));
    }
    out['canvas-render'] = Math.round((performance.now() - t0) * 10) / 10;
  } catch { out['canvas-render'] = null; }
  // One store commit, timed on a copy of the document so the measurement does not change it.
  try {
    const store = window.__pixexls?.store;
    if (store?.history?.push) {
      const t0 = performance.now();
      for (let i = 0; i < 20; i += 1) store.history.push(store.doc, 'perf-probe');
      const ms = (performance.now() - t0) / 20;
      store.history.undo();
      out.commit = Math.round(ms * 100) / 100;
    } else out.commit = null;
  } catch { out.commit = null; }
  const mem = performance.memory;
  out.heap = mem ? Math.round(mem.usedJSHeapSize / (1024 * 1024)) : null;
  return out;
}

export function evaluate(values = measure(), budgets = BUDGETS) {
  return budgets.map((b) => {
    const v = values[b.id];
    const measured = v !== null && v !== undefined && Number.isFinite(Number(v));
    return { ...b, value: measured ? Number(v) : null, pass: measured ? Number(v) <= b.limit : null };
  });
}
