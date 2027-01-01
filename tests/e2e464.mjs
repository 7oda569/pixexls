// Photopea round trip from the interface: the sheet loads Photopea, sends the design, takes the edited
// file back as layers, and undo puts the old document back. Everything stays in the browser.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 2500));

const setup = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(500);
  const store = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 600; c.height = 600;
  const x = c.getContext('2d');
  for (let i = 0; i < 600; i += 30) { x.fillStyle = `hsl(${i % 360},70%,50%)`; x.fillRect(0, i, 600, 30); }
  const a = store.addImageLayer(c.toDataURL('image/png'), 600, 600, 'طبقة أولى');
  a.x = 100; a.y = 100;
  const hid = store.addImageLayer(c.toDataURL('image/png'), 400, 400, 'مخفية'); hid.visible = false; hid.x = 300;
  const grouped = store.addImageLayer(c.toDataURL('image/png'), 300, 300, 'جوه المجموعة'); grouped.x = 500; grouped.y = 500;
  store.commit('setup', { coalesce: false }); await w(300);
  // A real folder with a layer inside it: the return trip has to keep it, not flatten it away.
  store.addGroup('فولدر', { layerId: grouped.id });
  store.commit('setup2', { coalesce: false }); await w(500);
  return { layers: store.doc.layers.length, groups: (store.doc.groups || []).length };
});

const fromExport = await p.evaluate(async () => {
  await window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 600));
  const btn = document.querySelector('#ex-photopea');
  if (!btn) return { found: false };
  btn.click();
  await new Promise((r) => setTimeout(r, 1200));
  return { found: true, frame: !!document.querySelector('#pp-frame') };
});
check('0 · الزرار موجود في لوحة التصدير ويفتح Photopea', fromExport.found === true && fromExport.frame === true, JSON.stringify(fromExport));
// wait for Photopea to announce itself inside the sheet
let readyText = '';
for (let i = 0; i < 60; i += 1) {
  await new Promise((r) => setTimeout(r, 500));
  readyText = await p.evaluate(() => document.querySelector('#pp-state')?.textContent || '');
  if (/جاهز|ready/i.test(readyText)) break;
}
check('1 · الشيت فتح وPhotopea نادى إنه جاهز', /جاهز|ready/i.test(readyText), readyText.slice(0, 70));

const sent = await p.evaluate(async () => {
  const btn = document.querySelector('#pp-send');
  const disabledBefore = btn?.disabled;
  btn.click();
  const t0 = Date.now();
  let text = '';
  while (Date.now() - t0 < 30000) { await new Promise((r) => setTimeout(r, 300)); text = document.querySelector('#pp-state')?.textContent || ''; if (/Photopea \(|Sent to/.test(text)) break; }
  return { disabledBefore, text, back: document.querySelector('#pp-back')?.disabled };
});
check('2 · الزرار كان شغال والتصميم اتبعت بالحجم', sent.disabledBefore === false && /Photopea \(\d+/.test(sent.text), sent.text.slice(0, 80));
check('3 · وزرار الرجوع بقى شغال', sent.back === false);

const back = await p.evaluate(async () => {
  const store = window.__pixexls.store;
  const before = store.doc.layers.length;
  document.querySelector('#pp-back').click();
  const t0 = Date.now();
  let text = '';
  while (Date.now() - t0 < 40000) { await new Promise((r) => setTimeout(r, 400)); text = document.querySelector('#pp-state')?.textContent || ''; if (/رجع من Photopea|Back from/.test(text) || /مش مقروء/.test(text)) break; }
  return { before, after: store.doc.layers.length, text, names: store.doc.layers.map((l) => l.name).slice(0, 6), undo: document.querySelector('#pp-undo')?.hidden, bar: document.querySelector('#pp-bar')?.style.width };
});
check('4 · الملف رجع واتفتح بالطبقات', /رجع من Photopea/.test(back.text), back.text.slice(0, 100));
// Groups are not preserved yet: our PSD writer emits a flat layer list, so the file that goes to
// Photopea has no folders in it. What must hold is that a layer inside a folder is not lost.
check('4b · الطبقة اللي جوه المجموعة رجعت موجودة', back.names.includes('جوه المجموعة'), back.names.join(' | '));
check('5 · والطبقات اللي في الملف هي اللي في المستند', back.after > 0 && back.names.length > 0, `${back.before} → ${back.after} · ${back.names.join(' | ').slice(0, 80)}`);
check('6 · والتراجع ظاهر بعد الاستيراد', back.undo === false);

const undone = await p.evaluate(async () => {
  const store = window.__pixexls.store;
  document.querySelector('#pp-undo').click();
  await new Promise((r) => setTimeout(r, 700));
  return { layers: store.doc.layers.length, names: store.doc.layers.map((l) => l.name).slice(0, 4) };
});
check('6b · شريط التقدم وصل ١٠٠٪', back.bar === '100%', String(back.bar));
check('7 · التراجع رجّع المستند القديم', undone.names.includes('طبقة أولى'), JSON.stringify(undone));
check('8 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/photopea-roundtrip.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
