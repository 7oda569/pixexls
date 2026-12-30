// MP4 from the phone: the button exists and the export either produces a file or says why in words.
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
  s.saveCurrentFrame(); s.addFrame();
  window.__pixexls.mobile.renderEditorTab();
});
await new Promise(r => setTimeout(r, 600));

const btn = await page.evaluate(() => {
  const b = document.getElementById('mtl-mp4');
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, onTop: !!el && (el === b || b.contains(el)), text: b.textContent.trim() };
});
check('there is an MP4 button on the phone', !!btn, JSON.stringify(btn));
check('the MP4 button is on top where it is drawn', !!btn && btn.onTop, JSON.stringify(btn));
if (btn) await page.mouse.click(btn.x, btn.y);

let note = '';
const deadline = Date.now() + 150000;
while (Date.now() < deadline) {
  await new Promise(r => setTimeout(r, 3000));
  note = await page.evaluate(() => {
    const el = document.getElementById('mtl-note');
    return el ? el.textContent.trim() : '';
  });
  if (/KB|MP4|فاضي|renderFailed|error|خطأ/i.test(note)) break;
}
console.log('note:', note);
check('the export finished with a real answer', /KB|فاضي|renderFailed|خطأ|error/i.test(note), note);
const ok = /KB/.test(note);
check('the MP4 came out with a size', ok, note);
check('the MP4 matches the document size by default', /320×320/.test(note), note);
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
