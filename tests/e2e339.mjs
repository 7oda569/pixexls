// Two things the audit caught: a control covered by another layer, and a curve that lived in the
// panel but never in the document. Both are checked here at 390.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2400));
const dismiss = await page.evaluate(() => {
  const b = [...document.querySelectorAll('#first-run button')].find((x) => /متشوفهاش|don't show|never/i.test(x.textContent));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
if (dismiss) { await page.mouse.click(dismiss.x, dismiss.y); await new Promise(r => setTimeout(r, 600)); }
const tab = await page.evaluate(() => {
  const b = document.querySelector('[data-mtab="timeline"]');
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
await page.mouse.click(tab.x, tab.y);
await new Promise(r => setTimeout(r, 800));

// 1) Every timeline control must be the thing a tap lands on, with the body at the top.
const ids = ['mtl-video', 'mtl-gif', 'mtl-mp4', 'mtl-save', 'mtl-key', 'mtl-key-del', 'mtl-audio', 'mtl-add'];
const cover = await page.evaluate((ids) => {
  const body = document.getElementById('mep-body');
  body.scrollTop = 0;
  return ids.map((id) => {
    const el = document.getElementById(id);
    if (!el) return { id, ok: false, hit: 'missing' };
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { id, ok: !!hit && (hit === el || el.contains(hit)), hit: hit ? (hit.id || hit.className) : 'none' };
  });
}, ids);
check('every timeline control is reachable without scrolling', cover.every((c) => c.ok),
  JSON.stringify(cover.filter((c) => !c.ok)) || 'all clear');

// 2) The curve must be written to the document, not only to the select.
await page.evaluate(() => {
  const s = window.__pixexls.store;
  const id = s.addLayer('shape');
  const layer = s.doc.layers.find((l) => l.id === (id && id.id ? id.id : id)) || s.active;
  layer.x = 20; layer.y = 20; layer.w = 100; layer.h = 100; layer.fill = '#22d3ee'; layer.shape = 'rect';
  layer.rev = (layer.rev || 0) + 1;
  s.commit('shape');
  window.__pixexls.mobile.renderEditorTab();
});
await new Promise(r => setTimeout(r, 600));
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.keyTimeMs = 0;
  s.addLayerKey(null, null, 'linear', null);
  const sel = document.getElementById('mtl-ease');
  sel.value = 'ease-out';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
});
await new Promise(r => setTimeout(r, 700));
const inDoc = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const keys = s.active.keys || [];
  return { keys: keys.length, ease: keys[0] && keys[0].ease, selValue: document.getElementById('mtl-ease').value };
});
check('the curve is stored on the key in the document', inDoc.ease === 'ease-out', JSON.stringify(inDoc));

// After an unrelated edit the panel must still show the curve that is stored, not "linear".
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.updateLayer(s.active.id, { x: 40 }, { label: 'nudge' });
  window.__pixexls.mobile.renderEditorTab();
});
await new Promise(r => setTimeout(r, 400));
const afterEdit = await page.evaluate(() => ({ value: document.getElementById('mtl-ease').value }));
check('the curve survives an unrelated edit and re-render', afterEdit.value === 'ease-out', JSON.stringify(afterEdit));

const shown = await page.evaluate(() => {
  const sel = document.getElementById('mtl-ease');
  return sel ? sel.value : 'absent';
});
check('the panel shows the curve that is on the key', shown === 'ease-out', shown);

const note = await page.evaluate(() => {
  const el = document.getElementById('mtl-video-note');
  return el ? { text: el.textContent.trim(), visible: el.getBoundingClientRect().height > 6 } : null;
});
check('the panel says video comes from the saved frame states',
  !!note && note.visible && /محفوظة|saved/.test(note.text), JSON.stringify(note));

// and it survives into the saved project, which is what an export would read
await page.evaluate(() => window.__pixexls.store.autosave.flush());
await new Promise(r => setTimeout(r, 1200));
const saved = await page.evaluate(async () => {
  const open = () => new Promise((res, rej) => {
    const rq = indexedDB.open('pixexls');
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
  const db = await open();
  const names = [...db.objectStoreNames];
  const store = names.includes('projects') ? 'projects' : names[0];
  const rows = await new Promise((res) => {
    const tx = db.transaction(store, 'readonly').objectStore(store).getAll();
    tx.onsuccess = () => res(tx.result || []);
    tx.onerror = () => res([]);
  });
  let found = null;
  const walk = (v, depth) => {
    if (found || depth > 4 || !v || typeof v !== 'object') return;
    if (Array.isArray(v.layers)) {
      for (const l of v.layers) if (Array.isArray(l.keys) && l.keys.length) { found = l.keys.map((k) => k.ease); return; }
    }
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  for (const r of rows) walk(r, 0);
  return { stores: names, rows: rows.length, eases: found };
});
check('the saved project carries the chosen curve', Array.isArray(saved.eases) && saved.eases.includes('ease-out'), JSON.stringify(saved));
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
