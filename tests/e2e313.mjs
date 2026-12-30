// Dependency map (req. 204): the document as a graph, and a real "what breaks if this goes" answer.
// The impact has to come from the edges — a layer that clips to another, a font a text layer needs —
// not from a count typed into the panel.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.store, { timeout: 30000 });

const setup = await page.evaluate(() => {
  document.getElementById('first-run')?.remove();
  const s = window.__pixexls.store;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const cv = document.createElement('canvas'); cv.width = 60; cv.height = 60;
  const c = cv.getContext('2d'); c.fillStyle = '#4fd1c5'; c.fillRect(0, 0, 60, 60);
  const base = s.addImageLayer(cv.toDataURL('image/png'), 60, 60, 'صورة الأساس');
  const clip = s.addLayer('shape', { shape: 'rect', x: 10, y: 10, w: 40, h: 40, fill: '#e8b464' });
  s.updateLayer(clip.id, { clipTo: base.id }, { label: 'clip', coalesce: false });
  const text = s.addLayer('text', { text: 'نص', font: 'Cairo', x: 20, y: 300 });
  return { base: base.id, clip: clip.id, text: text.id, layers: s.doc.layers.length };
});
check('التصميم اتعمل (صورة + طبقة بتتقص عليها + نص)', setup.layers === 3, JSON.stringify(setup));

const opened = await page.evaluate(async () => {
  const help = [...document.querySelectorAll('button')].find((b) => /^مساعدة$/.test((b.textContent || '').trim()));
  help.click();
  await new Promise((r) => setTimeout(r, 400));
  const item = [...document.querySelectorAll('button, [role="menuitem"]')].find((b) => /خريطة الاعتماد/.test(b.textContent || ''));
  if (!item) return 'no-item';
  item.click();
  await new Promise((r) => setTimeout(r, 800));
  return document.getElementById('sheet')?.hidden === false ? 'open' : 'closed';
});
check('اللوحة بتفتح من قائمة مساعدة', opened === 'open', opened);

await page.waitForFunction(() => /رابط اعتماد/.test(document.querySelector('#dg-state')?.textContent || ''), { timeout: 15000 }).catch(() => {});
const state = await page.evaluate(() => document.querySelector('#dg-state')?.textContent || '');
check('الخريطة اتبنت بأرقامها', /3 طبقة/.test(state) && /رابط اعتماد/.test(state), state.slice(0, 120));

// The image layer has a dependent (the clipped shape): its row must say so, and the impact must name it.
const imageNode = await page.evaluate(() => {
  const row = [...document.querySelectorAll('[data-dg-node]')].find((r) => /صورة الأساس/.test(r.textContent));
  return row ? { text: row.textContent.replace(/\s+/g, ' ').trim(), id: row.dataset.dgNode } : null;
});
check('صف الصورة بيقول إن فيه طبقة بتعتمد عليها', !!imageNode && /1 بيعتمد عليه/.test(imageNode.text), (imageNode && imageNode.text || '').slice(0, 90));

const impact = await page.evaluate(() => {
  const row = [...document.querySelectorAll('[data-dg-node]')].find((r) => /صورة الأساس/.test(r.textContent));
  row.querySelector('[data-dg-impact]').click();
  const out = document.querySelector(`[data-dg-out="${row.dataset.dgNode}"]`);
  return out ? { hidden: out.hidden, text: out.textContent.replace(/\s+/g, ' ').trim() } : null;
});
check('«لو حذفته» بيقول اللي هيتكسر بالاسم', !!impact && impact.hidden === false && /بيتقص على الطبقة دي/.test(impact.text), (impact && impact.text || '').slice(0, 110));

// The font node knows which text layer needs it.
const fontImpact = await page.evaluate(() => {
  const row = [...document.querySelectorAll('[data-dg-node]')].find((r) => /Cairo/.test(r.textContent));
  if (!row) return null;
  row.querySelector('[data-dg-impact]').click();
  const out = document.querySelector(`[data-dg-out="${row.dataset.dgNode}"]`);
  return { text: out ? out.textContent.replace(/\s+/g, ' ').trim() : '', deps: row.textContent.replace(/\s+/g, ' ').trim() };
});
check('الخط بيعرف مين محتاجه', !!fontImpact && /محتاج الخط ده/.test(fontImpact.text), (fontImpact && fontImpact.text || '').slice(0, 100));

// No button label in this panel may be clipped: a cut label reads as a typo (a scaled-down screenshot
// made «ابني الخريطة» look like «اسي الخريطة» once, and the fix is to keep this measurable).
const clipped = await page.evaluate(() => [...document.querySelectorAll('#sheet button')]
  .filter((b) => (b.textContent || '').trim() && b.scrollWidth > b.clientWidth + 1)
  .map((b) => (b.textContent || '').trim()));
check('مفيش نص زرار مقطوع في اللوحة', clipped.length === 0, clipped.join(' · '));

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));
await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
