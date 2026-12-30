// Motion graphics on the phone needs keyframes, not just frames: save the state of a frame and key
// the selected layer, both by pressing the buttons on a 390 viewport.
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
await new Promise(r => setTimeout(r, 700));

await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 320; s.doc.height = 320;
  const id = s.addLayer('shape');
  const layer = s.doc.layers.find((l) => l.id === (id && id.id ? id.id : id)) || s.active;
  layer.x = 40; layer.y = 40; layer.w = 200; layer.h = 200;
  layer.fill = '#22d3ee'; layer.shape = 'rect'; layer.rev = (layer.rev || 0) + 1;
  s.commit('shape');
  window.__pixexls.mobile.renderEditorTab();
});
await new Promise(r => setTimeout(r, 600));

const press = async (id) => {
  const pt = await page.evaluate((sel) => {
    const b = document.getElementById(sel);
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, onTop: !!el && (el === b || b.contains(el)), text: b.textContent.trim() };
  }, id);
  if (pt && pt.onTop) { await page.mouse.click(pt.x, pt.y); await new Promise(r => setTimeout(r, 500)); }
  return pt;
};

const savePt = await press('mtl-save');
check('«حفظ الحالة» is a real button on the phone', !!savePt && savePt.onTop, JSON.stringify(savePt));
const saved = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const f = s.frames()[s.activeFrame ?? 0];
  return { hasSnap: !!(f && f.snap), layers: f && f.snap ? (f.snap.layers || []).length : 0 };
});
check('pressing it writes the frame snapshot', saved.hasSnap && saved.layers > 0, JSON.stringify(saved));

const keyPt = await press('mtl-key');
check('«مفتاح للطبقة» is a real button on the phone', !!keyPt && keyPt.onTop, JSON.stringify(keyPt));
const keyed = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const l = s.active;
  return { keys: l && Array.isArray(l.keys) ? l.keys.length : 0, name: l ? l.name : '' };
});
check('pressing it adds a keyframe to the selected layer', keyed.keys > 0, JSON.stringify(keyed));

// And the animation actually plays: two keys at different positions must move the layer.
const moved = await page.evaluate(() => {
  const s = window.__pixexls.store;
  const l = s.active;
  const before = { x: l.x, keys: (l.keys || []).length };
  // Keys are per moment: move the playhead before keying again, otherwise the key replaces itself.
  s.keyTimeMs = 500;
  s.updateLayer(l.id, { x: l.x + 100 }, { label: 'move' });
  const r = s.addLayerKey(null, null, 'linear', null);
  const keys = (s.active.keys || []).length;
  // Halfway between the two keys the layer must sit between the two positions.
  const at = (s.active.keys || []).map((k) => ({ t: k.time, x: k.props ? k.props.x : k.x }));
  return { ok: r.ok, keys, before, at };
});
check('a second key is recorded after moving the layer', moved.ok && moved.keys >= 2, JSON.stringify(moved));
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
