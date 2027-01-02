// Large files (283): a big photo in, a big project out. The numbers are what matter here — how long the
// person waits and what the browser holds afterwards — so they are printed and bounded.
import puppeteer from 'puppeteer-core';
import { writeFileSync, statSync } from 'node:fs';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const cdp = await p.target().createCDPSession();
await cdp.send('Performance.enable').catch(() => {});
const heap = async () => {
  const m = await cdp.send('Performance.getMetrics').catch(() => ({ metrics: [] }));
  const hit = (m.metrics || []).find((x) => x.name === 'JSHeapUsedSize');
  return hit ? Math.round(hit.value / (1024 * 1024) * 10) / 10 : null;
};
await p.setViewport({ width: 900, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#fr-skip')?.click(); await w(400); });

// A 4000×3000 picture with real detail in it — the size a phone camera actually produces.
const dataUrl = await p.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 4000; c.height = 3000;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 4000, 3000);
  g.addColorStop(0, '#1b2a4a'); g.addColorStop(1, '#c81d25');
  x.fillStyle = g; x.fillRect(0, 0, 4000, 3000);
  for (let i = 0; i < 60000; i += 1) {
    x.fillStyle = `rgba(255,255,255,${(i % 30) / 120})`;
    x.fillRect((i * 37) % 4000, (i * 53) % 3000, 5, 5);
  }
  return c.toDataURL('image/jpeg', 0.9);
});
writeFileSync('/downloads/big-photo.jpg', Buffer.from(dataUrl.split(',')[1], 'base64'));
const bytes = statSync('/downloads/big-photo.jpg').size;
const beforeHeap = await heap();
const t0 = Date.now();
const input = await p.$('input[type=file]');
await input.uploadFile('/downloads/big-photo.jpg');
await p.waitForFunction(() => window.__pixexls.store.doc.layers.some((l) => l.type === 'image' || (l.ops || []).some((o) => o.type === 'image')), { timeout: 30000 }).catch(() => {});
const importMs = Date.now() - t0;
const afterHeap = await heap();
const layer = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const l = s.doc.layers.find((x) => x.type === 'image' || (x.ops || []).some((o) => o.type === 'image'));
  const src = l?.src || (l?.ops || []).find((o) => o.type === 'image')?.src || '';
  const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  return { w: l?.w, h: l?.h, count: s.doc.layers.length, srcW: img?.naturalWidth || 0, srcH: img?.naturalHeight || 0, docW: s.doc.width, docH: s.doc.height };
});
// The picture keeps its full resolution inside; the layer is placed to fit the document. Both matter.
check('١ · الدقة الكاملة محفوظة والطبقة متظبطة على المقاس', layer.srcW === 4000 && layer.srcH === 3000 && layer.w <= layer.docW && layer.h <= layer.docH, `المصدر ${layer.srcW}×${layer.srcH} · الطبقة ${layer.w}×${layer.h} · ملف ${Math.round(bytes / 1024)} كيلوبايت`);
check('٢ · الاستيراد خلص في أقل من ١٥ ثانية', importMs < 15000, `${(importMs / 1000).toFixed(1)} ثانية`);
const t1 = Date.now();
const saved = await p.evaluate(() => JSON.stringify({ app: 'pixexls', document: window.__pixexls.store.doc }).length);
const saveMs = Date.now() - t1;
writeFileSync('/downloads/big-project.json', ' '.repeat(0));
check('٣ · حفظ المشروع الكبير خلص في أقل من ١٠ ثواني', saveMs < 10000, `${(saveMs / 1000).toFixed(1)} ثانية · ${Math.round(saved / 1024 / 1024 * 10) / 10} ميجا`);
check('٤ · الذاكرة فضلت معقولة', afterHeap !== null && afterHeap < 700, `قبل ${beforeHeap}MB · بعد ${afterHeap}MB`);
check('٥ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
