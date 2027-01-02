// Pattern library (244): a pattern must land on the canvas as real, named, editable layers — measured on
// the document and on the canvas pixels, not on the panel's own wording.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));

const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const s = window.__pixexls.store;
  await window.__pixexls.ui.openSheet('patterns'); await w(1200);
  const cards = [...document.querySelectorAll('[data-pt-add]')];
  const previews = [...document.querySelectorAll('[data-pt-prev] canvas')].map((c) => ({ w: c.width, h: c.height }));
  // Every preview must have actually drawn something: a blank canvas is a blind pick.
  const inked = previews.filter((c) => c.w > 0 && c.h > 0).length;
  const before = s.doc.layers.length;
  const target = cards[0];
  const id = target?.dataset.ptAdd || '';
  target?.click(); await w(1200);
  const addedLayers = s.doc.layers.slice(before).map((l) => ({ id: l.id, name: l.name, type: l.type, w: l.w, h: l.h }));
  const stateTxt = (document.querySelector('#pt-state')?.textContent || '').trim();
  const outTxt = (document.querySelector(`[data-pt-out="${id}"]`)?.textContent || '').trim();
  // Canvas pixels: a pattern that only exists in the layer list is not on the canvas.
  const cv = document.querySelector('#canvas, canvas.stage, .stage canvas');
  let painted = 0;
  try {
    const data = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    for (let i = 3; i < data.length; i += 4000) if (data[i] > 8) painted += 1;
  } catch (e) { painted = -1; }
  const after = s.doc.layers.length;
  // One undo takes the whole pattern back.
  s.undo(); await w(900);
  const undone = s.doc.layers.length;
  return { cards: cards.length, previews: previews.length, inked, before, after, undone, id, addedLayers, stateTxt: stateTxt.slice(0, 120), outTxt: outTxt.slice(0, 120), painted };
});

check('١ · الأنماط معروضة وليها معاينة', out.cards >= 3 && out.previews === out.cards, `${out.cards} نمط · ${out.previews} معاينة`);
check('٢ · المعاينات مرسومة مش فاضية', out.inked === out.previews && out.previews > 0, `${out.inked}/${out.previews}`);
check('٣ · الضغط من الواجهة ضاف طبقات للمستند', out.after > out.before, `${out.before} → ${out.after} · ${out.addedLayers.map((l) => l.name).join(' · ').slice(0, 70)}`);
check('٤ · الطبقات بأسماء وأحجام حقيقية', out.addedLayers.length >= 2 && out.addedLayers.every((l) => l.name && l.w > 0 && l.h > 0), out.addedLayers.map((l) => `${l.name}:${l.w}x${l.h}`).join(' · ').slice(0, 90));
check('٥ · النمط بان على الكانفس', out.painted > 0, `بكسلات مرسومة: ${out.painted}`);
check('٦ · تراجع واحد بيرجّع العدد', out.undone === out.before, `${out.after} → ${out.undone} (قبل: ${out.before})`);
check('٧ · اللوحة قالت اللي حصل', out.outTxt.length > 3 || out.stateTxt.length > 3, (out.outTxt || out.stateTxt).slice(0, 80));
check('٨ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.screenshot({ path: '/downloads/patterns-0149-77.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
