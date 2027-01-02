// Backup and restore (366): a project saved to a file and opened again must come back with the same
// design — same layers, same positions, same colours, same text. Measured on the published site.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 900, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#fr-skip')?.click(); await w(400); });

const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  s.doc.layers.push({ id: 'rt-1', name: 'مستطيل', type: 'shape', shape: 'rect', x: 33, y: 44, w: 210, h: 120, fill: '#c81d25', visible: true, opacity: 0.7, blend: 'multiply' });
  s.doc.layers.push({ id: 'rt-2', name: 'عنوان', type: 'text', text: 'بيكسلز عربي', x: 60, y: 300, w: 500, h: 90, size: 44, color: '#f4f6fa', visible: true, opacity: 1, blend: 'normal' });
  s.commit('round-trip-prep', { coalesce: false });
  await w(300);
  const key = (l) => `${l.type}|${l.name}|${l.x},${l.y}|${l.w}x${l.h}|${l.fill || l.color || ''}|${l.text || ''}|${l.opacity}|${l.blend}`;
  const before = s.doc.layers.map(key);
  const text = JSON.stringify({ app: 'pixexls', document: s.doc });
  const size = text.length;
  // Wipe the document the way a new project would, then open the saved file back into it.
  const empty = JSON.stringify({ app: 'pixexls', document: { id: 'x', name: 'مسودة', width: s.doc.width, height: s.doc.height, layers: [], activeLayerId: null } });
  const wiped = await s.importProjectFile(empty);
  const afterWipe = s.doc.layers.length;
  const back = await s.importProjectFile(text);
  const after = s.doc.layers.map(key);
  const same = before.length === after.length && before.every((k, i) => k === after[i]);
  return { wiped: wiped.ok, afterWipe, back: back.ok, before: before.length, after: after.length, same, size };
});
check('١ · المشروع اتحفظ في نص واحد', out.size > 100, `${Math.round(out.size / 1024)} كيلوبايت`);
check('٢ · المستند اتمسح قبل الاسترجاع', out.wiped === true && out.afterWipe === 0, `${out.afterWipe} طبقة`);
check('٣ · والملف اتقرا تاني', out.back === true);
check('٤ · والتصميم رجع مطابق بالحرف', out.same === true, `${out.before} → ${out.after} طبقة`);
check('٥ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 100));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
