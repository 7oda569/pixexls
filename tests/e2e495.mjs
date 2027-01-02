// File type detection (284): PNG, JPEG and WebP each come in and become a layer of the right size. The
// bytes are made here, so a wrong size is a wrong detector — not a wrong picture.
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';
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

const files = await p.evaluate(() => {
  const mk = (w, h, type) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.fillStyle = '#c81d25'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#f4f6fa'; x.fillRect(10, 10, 40, 40);
    return c.toDataURL(type);
  };
  return { png: mk(320, 200, 'image/png'), jpg: mk(240, 180, 'image/jpeg'), webp: mk(200, 150, 'image/webp') };
});
for (const [name, dataUrl] of Object.entries(files)) {
  writeFileSync(`/downloads/detect-${name}.${name === 'jpg' ? 'jpg' : name}`, Buffer.from(dataUrl.split(',')[1], 'base64'));
}
const expect = { png: [320, 200], jpg: [240, 180], webp: [200, 150] };
for (const [name, size] of Object.entries(expect)) {
  const before = await p.evaluate(() => window.__pixexls.store.doc.layers.length);
  const input = await p.$('input[type=file]');
  await input.uploadFile(`/downloads/detect-${name}.${name === 'jpg' ? 'jpg' : name}`);
  await new Promise((r) => setTimeout(r, 1800));
  const got = await p.evaluate(() => {
    const s = window.__pixexls.store;
    const l = s.doc.layers[s.doc.layers.length - 1];
    return { count: s.doc.layers.length, w: l?.w, h: l?.h, type: l?.type };
  });
  check(`${name.toUpperCase()} دخل كطبقة بمقاسه (${size[0]}×${size[1]})`, got.count > before && got.w === size[0] && got.h === size[1], `${got.w}×${got.h} · ${got.type}`);
}
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
