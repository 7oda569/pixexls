// Embedded assets (278): a project file must carry its pictures inside it, so opening it on another device
// shows the design — not a blank box. Checked by carrying the file to a fresh page and decoding the image.
import puppeteer from 'puppeteer-core';
import { writeFileSync, readFileSync } from 'node:fs';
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

const png = await p.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 300; c.height = 200;
  const x = c.getContext('2d'); x.fillStyle = '#c81d25'; x.fillRect(0, 0, 300, 200);
  x.fillStyle = '#f4f6fa'; x.beginPath(); x.arc(150, 100, 60, 0, Math.PI * 2); x.fill();
  return c.toDataURL('image/png');
});
writeFileSync('/downloads/embedded.png', Buffer.from(png.split(',')[1], 'base64'));
const input = await p.$('input[type=file]');
await input.uploadFile('/downloads/embedded.png');
await new Promise((r) => setTimeout(r, 2000));
const saved = await p.evaluate(() => JSON.stringify({ app: 'pixexls', document: window.__pixexls.store.doc }));
writeFileSync('/downloads/embedded-project.json', saved, 'utf8');
const hasInline = /data:image\/png;base64,/.test(saved);
check('١ · ملف المشروع فيه الصورة جوّاه', hasInline === true, `${Math.round(saved.length / 1024)} كيلوبايت`);

// A fresh page — like another device — opens the file and the picture must decode.
const p2 = await b.newPage(); await p2.setCacheEnabled(false);
await p2.setViewport({ width: 900, height: 900 });
await p2.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
const text = readFileSync('/downloads/embedded-project.json', 'utf8');
const out = await p2.evaluate(async (t) => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const s = window.__pixexls.store;
  const r = await s.importProjectFile(t);
  await w(900);
  const layer = s.doc.layers.find((l) => l.type === 'image' || (l.ops || []).some((o) => o.type === 'image'));
  const src = layer?.src || (layer?.ops || []).find((o) => o.type === 'image')?.src || '';
  const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  return { ok: r.ok, layers: s.doc.layers.length, hasSrc: !!src, decoded: !!img && img.naturalWidth > 0, size: img ? `${img.naturalWidth}×${img.naturalHeight}` : '' };
}, text);
check('٢ · الملف اتقرا في صفحة تانية', out.ok === true && out.layers >= 2, `${out.layers} طبقة`);
check('٣ · والصورة جوّاه بتتقري فعلًا', out.decoded === true, out.size || 'مش مقروءة');
check('٤ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
