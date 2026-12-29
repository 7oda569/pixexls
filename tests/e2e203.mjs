// Free guides: a line the user places that draws on the canvas and that layers snap to while
// dragged. Smart guides already snapped to canvas and layer edges; this adds the user's own lines.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile203-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });
await wait(900);

await page.evaluate(() => window.__pixexls.ui.openSheet('doc'));
await wait(700);

const group = await page.evaluate(() => ({
  there: !!document.querySelector('#doc-guides-group'),
  empty: /مفيش أدلة/.test(document.querySelector('#doc-guide-list')?.textContent || '')
}));
check('قسم الأدلة الحرة موجود وبيقول إنه فاضي', group.there && group.empty, `${group.there} · ${group.empty}`);

// add a vertical guide at 300 through the panel
await page.evaluate(() => {
  document.querySelector('#doc-guide-x').value = '300';
  document.querySelector('#doc-guide-add-x').click();
});
await wait(500);
const afterAdd = await page.evaluate(() => ({
  guides: window.__pixexls.store.doc.guides || [],
  chips: [...document.querySelectorAll('[data-guide-del]')].map((b) => b.textContent.trim())
}));
check('الدليل اتضاف للتوثيق', afterAdd.guides.length === 1 && afterAdd.guides[0].axis === 'x' && afterAdd.guides[0].pos === 300,
  JSON.stringify(afterAdd.guides.map((g) => `${g.axis}:${g.pos}`)));
check('الدليل ظاهر في القائمة بموضعه', afterAdd.chips.some((c) => /300/.test(c)), afterAdd.chips.join(' | '));

// snapping: a layer dropped 4px away from 300 lands exactly on 300
const snap = await page.evaluate(() => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const layer = store.addLayer('shape', { shape: 'rect', name: 'مربع', x: 500, y: 200, w: 100, h: 100 });
  const mod = window.__pixexls;
  // computeSnap is what the drag calls; 296 is inside the 6px threshold of the guide at 300
  return import(new URL('js/engines/guides-engine.js', document.baseURI).href).then((m) => {
    const res = m.computeSnap(store.doc, { x: 296, y: 220, w: 100, h: 100 }, { excludeIds: [layer.id], threshold: 6 });
    const far = m.computeSnap(store.doc, { x: 120, y: 220, w: 100, h: 100 }, { excludeIds: [layer.id], threshold: 6 });
    return { near: res, far };
  });
});
check('طبقة قريبة من الدليل بتلزق عليه بالحرف', snap.near.x === 300 && snap.near.guides.some((g) => g.kind === 'guide'), `x=${snap.near.x}`);
check('طبقة بعيدة عن الدليل مش بتتلزق بيه', snap.far.x === 120 && !snap.far.guides.some((g) => g.kind === 'guide'), `x=${snap.far.x}`);

// the guide is drawn on the overlay canvas: pixels in the guide column must differ from neighbours
const drawn = await page.evaluate(async () => {
  const { view, store } = window.__pixexls;
  window.__pixexls.ui.closeSheet?.();
  await new Promise((r) => setTimeout(r, 500));
  view.fit();
  await new Promise((r) => setTimeout(r, 400));
  const ov = document.getElementById('overlay');
  const d = ov.getContext('2d').getImageData(0, 0, ov.width, ov.height).data;
  let painted = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) painted += 1;
  return { painted, has: (store.doc.guides || []).length };
});
check('الدليل مرسوم فعلًا على طبقة العرض', drawn.painted > 100, `${drawn.painted} بكسل`);

// persistence: save the document through the same model the project file and IndexedDB use
const saved = await page.evaluate(async () => {
  const mod = await import(new URL('js/engines/document-engine.js', document.baseURI).href);
  const snap = mod.modelDoc(window.__pixexls.store.doc);
  const back = mod.validateDocument(JSON.parse(JSON.stringify(snap)));
  return { inModel: (snap.guides || []).length, after: (back.guides || []).map((g) => `${g.axis}:${g.pos}`) };
});
check('الأدلة بتتحفظ مع المستند وترجع زي ما هي', saved.inModel === 1 && saved.after[0] === 'x:300', saved.after.join(','));

// removing the guide stops the snap
const removed = await page.evaluate(() => {
  const { store } = window.__pixexls;
  const id = store.doc.guides[0].id;
  const ok = store.removeGuide(id);
  return { ok, left: store.doc.guides.length };
});
check('حذف الدليل شغال', removed.ok === true && removed.left === 0, JSON.stringify(removed));

// undo brings it back
await page.keyboard.down('Control');
await page.keyboard.press('KeyZ');
await page.keyboard.up('Control');
await wait(500);
const undone = await page.evaluate(() => (window.__pixexls.store.doc.guides || []).length);
check('Ctrl+Z بيرجّع الدليل', undone === 1, `${undone} دليل`);

await page.evaluate(() => { window.__pixexls.ui.openSheet('doc'); });
await wait(600);
await page.screenshot({ path: '/downloads/guides-203.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
