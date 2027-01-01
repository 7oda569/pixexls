// Groups survive the file: a document with a folder holding layers is written to PSD and read back, and
// the folder comes back as a folder with its children inside it, not as a flat list.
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

const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const store = window.__pixexls.store;
  const base = new URL('.', location.href).href;
  const { exportPsd } = await import(`${base}js/engines/export-engine.js`);
  const { readPsd } = await import(`${base}js/engines/psd-reader.js`);
  const paint = () => { const c = document.createElement('canvas'); c.width = 300; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#3a7'; x.fillRect(0, 0, 300, 300); for (let i = 0; i < 300; i += 20) { x.fillStyle = `hsl(${i},70%,50%)`; x.fillRect(0, i, 300, 20); } return c.toDataURL('image/png'); };
  store.addImageLayer(paint(), 300, 300, 'برّا الفولدر');
  const a = store.addImageLayer(paint(), 300, 300, 'داخل واحد');
  const c2 = store.addImageLayer(paint(), 300, 300, 'داخل اتنين');
  store.commit('setup', { coalesce: false }); await w(300);
  const g = store.addGroup('فولدر الاختبار', { layerId: a.id });
  c2.group = g.id;
  store.commit('setup2', { coalesce: false }); await w(400);
  const before = { layers: store.doc.layers.length, groups: (store.doc.groups || []).length, inside: store.doc.layers.filter((l) => l.group === g.id).map((l) => l.name) };
  const blob = (await exportPsd(store.doc, { compressed: false })).blob;
  let parsed = null; let readError = null;
  try { parsed = readPsd(await blob.arrayBuffer()); } catch (err) { readError = String(err && err.message || err); }
  if (!parsed) return { before, readError, size: blob.size };
  const groups = parsed.layers.filter((z) => z.kind === 'group');
  const names = [];
  const walk = (nodes, depth) => { for (const n of nodes) { if (n.kind === 'group') { names.push(`${'  '.repeat(depth)}[${n.name}]`); walk(n.children || [], depth + 1); } else names.push(`${'  '.repeat(depth)}${n.rec.name}`); } };
  walk(parsed.layers, 0);
  return { before, groupCount: groups.length, groupNames: groups.map((z) => z.name), tree: names, size: blob.size };
});

check('1 · المستند فيه فولدر جواه طبقتين', out.before.groups === 1 && out.before.inside.length >= 2, JSON.stringify(out.before));
if (out.readError) { console.log('READ ERROR:', out.readError); }
check('2 · الملف المكتوب فيه مجموعة واحدة', out.groupCount === 1, `${out.groupCount} · ${JSON.stringify(out.groupNames)}`);
check('3 · والفولدر رجع باسمه', (out.groupNames[0] || '').includes('فولدر الاختبار'), out.groupNames[0] || '—');
check('4 · والطبقات جواه مش مسطّحة', out.tree.some((l) => l.startsWith('  ')), out.tree.join(' | '));
// A document with no folders must write exactly like before: no dividers, no groups on the way back.
const flat = await p.evaluate(async () => {
  const base = new URL('.', location.href).href;
  const { exportPsd } = await import(`${base}js/engines/export-engine.js`);
  const { readPsd } = await import(`${base}js/engines/psd-reader.js`);
  const store = window.__pixexls.store;
  const doc = { ...store.doc, groups: [], layers: store.doc.layers.map((l) => ({ ...l, group: undefined })) };
  const blob = (await exportPsd(doc, { compressed: false })).blob;
  const parsed = readPsd(await blob.arrayBuffer());
  return { layers: parsed.layers.filter((z) => z.kind === 'layer').length, groups: parsed.layers.filter((z) => z.kind === 'group').length, expected: doc.layers.length };
});
check('5 · مستند من غير فولدرات بيتكتب وبيتقرا زي الأول', flat.groups === 0 && flat.layers === flat.expected, JSON.stringify(flat));

// The real check: the file goes to Photopea and comes back — the folder must still be a folder.
const trip = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  await window.__pixexls.ui.openSheet('photopea');
  for (let i = 0; i < 60; i += 1) { await w(500); if (/جاهز/.test(document.querySelector('#pp-state')?.textContent || '')) break; }
  document.querySelector('#pp-send').click();
  for (let i = 0; i < 60; i += 1) { await w(400); if (/Photopea \(/.test(document.querySelector('#pp-state')?.textContent || '')) break; }
  document.querySelector('#pp-back').click();
  let text = '';
  for (let i = 0; i < 80; i += 1) { await w(400); text = document.querySelector('#pp-state')?.textContent || ''; if (/رجع من Photopea|مش مقروء/.test(text)) break; }
  const store = window.__pixexls.store;
  return { text, groups: (store.doc.groups || []).map((g) => g.name), grouped: store.doc.layers.filter((l) => l.group).map((l) => l.name) };
});
check('6 · الفولدر رجع فولدر من Photopea', trip.groups.length >= 1 && trip.groups.some((n) => n.includes('فولدر')), JSON.stringify(trip.groups));
check('7 · والطبقات رجعت جواه', trip.grouped.length >= 1, JSON.stringify(trip.grouped));
check('8 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
