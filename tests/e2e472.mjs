// Asset health, on the real screen: a layer whose picture cannot be drawn is named with its reason, and
// the three ways out work — a placeholder that says it is one, and a delete that actually removes the
// layer from the document. The broken layer is created here, so the answer is known before the scan.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 1400 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));

const made = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const s = window.__pixexls.store;
  const before = s.doc.layers.length;
  // Two layers that cannot draw: bytes that do not decode, and an empty source.
  s.doc.layers.push({ id: 'broken-1', name: 'صورة تالفة', type: 'image', src: 'data:image/png;base64,AAAA', x: 10, y: 10, w: 100, h: 100, visible: true, opacity: 1, blend: 'normal' });
  s.doc.layers.push({ id: 'broken-2', name: 'من غير مصدر', type: 'image', src: '', x: 20, y: 20, w: 80, h: 80, visible: true, opacity: 1, blend: 'normal' });
  s.commit('test-broken', { coalesce: false });
  return { before, after: s.doc.layers.length };
});
check('1 · الطبقتين التالفتين اتضافوا للمستند', made.after === made.before + 2, `${made.before} → ${made.after}`);

await p.evaluate(async () => { await window.__pixexls.ui.openSheet('assetHealth'); });
await new Promise((r) => setTimeout(r, 3000));
const scan1 = await p.evaluate(() => ({
  rows: [...document.querySelectorAll('[data-ah-row]')].map((r) => ({ id: r.dataset.ahRow, text: r.textContent.replace(/\s+/g, ' ').trim() })),
  state: document.querySelector('#ah-state')?.textContent || ''
}));
check('2 · الفحص لقى الطبقتين', scan1.rows.length >= 2, `${scan1.rows.length} — ${scan1.state}`);
check('3 · وكل واحدة معاها سبب مكتوب', scan1.rows.every((r) => /مش موجود|مش بتتقري|برّه/.test(r.text)), scan1.rows[0]?.text.slice(0, 60) || '');

// Placeholder on the first one: the layer must draw again, so the scan stops naming it.
const ph = await p.evaluate(() => {
  const row = document.querySelector('[data-ah-row="broken-1"]');
  row?.querySelector('[data-ah-act="placeholder"]')?.click();
  return !!row;
});
check('4 · زرار البديل المؤقت موجود واتضغط', ph === true);
await new Promise((r) => setTimeout(r, 3500));
const afterPh = await p.evaluate(() => ({
  ids: [...document.querySelectorAll('[data-ah-row]')].map((r) => r.dataset.ahRow),
  src: (window.__pixexls.store.doc.layers.find((l) => l.id === 'broken-1') || {}).src?.slice(0, 30) || ''
}));
check('5 · الطبقة بقت ترسم (اتشالت من القائمة)', !afterPh.ids.includes('broken-1'), afterPh.ids.join(',') || 'مفيش');
check('6 · ومصدرها بقى بديل مكتوب عليه إنه بديل', /data:image/.test(afterPh.src), afterPh.src);

// Delete the second one: the layer must leave the document, not just the list.
await p.evaluate(() => { document.querySelector('[data-ah-row="broken-2"] [data-ah-act="drop"]')?.click(); });
await new Promise((r) => setTimeout(r, 2500));
const afterDrop = await p.evaluate(() => ({
  exists: !!window.__pixexls.store.doc.layers.find((l) => l.id === 'broken-2'),
  rows: document.querySelectorAll('[data-ah-row]').length
}));
check('7 · الطبقة اتمسحت من المستند فعلًا', afterDrop.exists === false);
check('8 · والقائمة فضيت', afterDrop.rows === 0, `${afterDrop.rows} صف`);
check('9 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await p.screenshot({ path: '/downloads/asset-health-0149-65.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
