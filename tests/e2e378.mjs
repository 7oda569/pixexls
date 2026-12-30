// Item 156 — the history panel. Rows must match the actions taken, and "go here" must put the document
// back into the state of that step (measured on the document, not on the panel).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

// Three separate actions, each its own step.
const state = () => page.evaluate(() => {
  const s = window.__pixexls.store;
  return { layers: s.doc.layers.length, names: s.doc.layers.map((l) => l.name).join('|'), x: Math.round(s.doc.layers[s.doc.layers.length - 1]?.x || 0) };
});
await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.newDocument({ name: 'history test', width: 600, height: 600, background: '#ffffff' });
  const add = (fill, x) => {
    const r = s.addLayer('shape');
    const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
    Object.assign(l, { x, y: 40, w: 160, h: 120, fill, shape: 'rect', rev: (l.rev || 0) + 1 });
    s.commit('shape-add');
    return l;
  };
  add('#e11d48', 40);
  await new Promise((r) => setTimeout(r, 120));
  add('#2563eb', 220);
  await new Promise((r) => setTimeout(r, 120));
  const last = s.doc.layers[s.doc.layers.length - 1];
  s.updateLayer(last.id, { x: 300 }, { label: 'layer-move' });
  await new Promise((r) => setTimeout(r, 200));
});
const final = await state();
check('three steps produced three layers', final.layers === 3, JSON.stringify(final));

await page.evaluate(() => window.__pixexls.ui.openSheet('history'));
await new Promise((r) => setTimeout(r, 800));
const panel = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('[data-hist]')].map((b) => ({ i: Number(b.dataset.hist), text: b.parentElement.querySelector('span:nth-child(2)')?.textContent.trim(), active: b.disabled }));
  return { rows, count: rows.length };
});
check('the panel lists the steps', panel.count >= 3, `${panel.count} rows: ${panel.rows.map((r) => r.text).join(' · ')}`);
check('one row is marked "you are here"', panel.rows.some((r) => r.active), JSON.stringify(panel.rows.find((r) => r.active) || null));

// Jump by the step's own index (data-hist), not by its position on screen: the panel lists newest first.
const jump = async (index) => {
  await page.evaluate(() => window.__pixexls.ui.openSheet('history'));
  await new Promise((r) => setTimeout(r, 700));
  const ok = await page.evaluate((i) => {
    const b = document.querySelector(`[data-hist="${i}"]`);
    if (!b) return false;
    b.click();
    return true;
  }, index);
  await new Promise((r) => setTimeout(r, 900));
  return ok;
};
const maxIndex = Math.max(...panel.rows.map((r) => r.i));
check('the last step is the one the document is on', maxIndex === panel.rows.find((r) => r.active)?.i, `max ${maxIndex}`);
const backOk = await jump(0);
const back = await state();
// Step 1 in this document is "add layer": the document there holds the background plus that empty
// layer, and no shape yet.
check('"go here" restores the first step on the document', backOk && back.layers === 1 && back.names === 'Background', `layers ${back.layers} (${back.names}) at step 0`);
const midOk = await jump(1);
const mid = await state();
check('a middle step shows the document as it was then', midOk && mid.layers === 2, `layers ${mid.layers} (${mid.names}) at step 1`);
const forwardOk = await jump(maxIndex);
const forward = await state();
check('the steps ahead are still there after a jump back', forwardOk && forward.layers === 3 && forward.x === 300, `${JSON.stringify(forward)} (max step ${maxIndex})`);
check('no page errors', errs.length === 0, errs.join(' | '));
const pass = results.filter((r) => r.p).length;
console.log(`\n${pass}/${results.length}`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
