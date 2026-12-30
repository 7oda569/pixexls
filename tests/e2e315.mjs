// Reference collections (req. 248): references kept inside the project, grouped, with the numbers taken
// at add time. The test proves they survive a reload (so they are in the document, not in a session),
// that a renamed .png is refused here too, and that compare returns real numbers.
import puppeteer from 'puppeteer-core';
import { writeFileSync, readFileSync } from 'node:fs';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A real 48×48 image with three colour bands: a 1×1 pixel has no palette to measure, so the compare
// step would legitimately have nothing to say.
writeFileSync('/tmp/ref.png', readFileSync(new URL('./fixtures-ref.png', import.meta.url)));
writeFileSync('/tmp/ref-fake.png', Buffer.from('<!doctype html><html><body>x</body></html>'));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await page.evaluate(() => { document.getElementById('first-run')?.remove(); });

const opened = await page.evaluate(async () => {
  const help = [...document.querySelectorAll('button')].find((b) => /^مساعدة$/.test((b.textContent || '').trim()));
  help.click();
  await new Promise((r) => setTimeout(r, 400));
  const item = [...document.querySelectorAll('button, [role="menuitem"]')].find((b) => /مجموعات المراجع/.test(b.textContent || ''));
  if (!item) return 'no-item';
  item.click();
  await new Promise((r) => setTimeout(r, 700));
  return document.getElementById('sheet')?.hidden === false ? 'open' : 'closed';
});
check('اللوحة بتفتح من قائمة مساعدة', opened === 'open', opened);

const created = await page.evaluate(async () => {
  document.querySelector('#rc-name').value = 'مراجع العميل';
  document.querySelector('#rc-create').click();
  await new Promise((r) => setTimeout(r, 400));
  return { cols: (window.__pixexls.store.doc.referenceCollections || []).length, text: document.querySelector('#rc-state')?.textContent || '' };
});
check('مجموعة بتتعمل بالاسم', created.cols === 1, created.text.slice(0, 60));

const colId = await page.evaluate(() => window.__pixexls.store.doc.referenceCollections[0].id);
const input = await page.$(`#rc-file-${colId}`);
check('فيه خانة إضافة مرجع', !!input);
await input.uploadFile('/tmp/ref-fake.png');
await wait(900);
const refused = await page.evaluate(() => document.querySelector('#rc-state')?.textContent || '');
check('ملف اسمه png وجواه HTML بيترفض هنا كمان', /مش عارف نوع الملف/.test(refused), refused.slice(0, 70));

await input.uploadFile('/tmp/ref.png');
await wait(1400);
const added = await page.evaluate(() => {
  const c = window.__pixexls.store.doc.referenceCollections[0];
  return { items: c.items.length, hasThumb: !!(c.items[0] && c.items[0].thumb), name: c.items[0] && c.items[0].name, imgShown: !!document.querySelector('[data-rc-item] img') };
});
check('مرجع حقيقي بيتضاف بصورته المصغّرة', added.items === 1 && added.hasThumb && added.imgShown, JSON.stringify(added).slice(0, 90));

// A design with something in it, otherwise there is nothing to compare against (and the panel says so).
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.addLayer('shape', { shape: 'rect', x: 0, y: 0, w: 400, h: 400, fill: '#e8b464' });
  s.commit('compare-setup');
});
const compare = await page.evaluate(async () => {
  const btn = document.querySelector('[data-rc-compare]');
  btn.click();
  await new Promise((r) => setTimeout(r, 300));
  const out = document.querySelector('[data-rc-out]');
  return { hidden: out?.hidden, text: (out?.textContent || '').slice(0, 90) };
});
check('«قارن» بيرجع أرقام مش كلام عام', compare.hidden === false && /%/.test(compare.text), compare.text);

// Reload: the collection has to come back from the document itself (autosave is debounced).
await wait(3200);
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.store, { timeout: 30000 });
await wait(1500);
const afterReload = await page.evaluate(() => {
  const cols = window.__pixexls.store.doc.referenceCollections || [];
  return { cols: cols.length, items: cols[0] ? cols[0].items.length : 0 };
});
check('المجموعة والمرجع لسه موجودين بعد reload', afterReload.cols === 1 && afterReload.items === 1, JSON.stringify(afterReload));

const cleaned = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('referenceSets');
  await new Promise((r) => setTimeout(r, 700));
  document.querySelector('[data-rc-remove]')?.click();
  await new Promise((r) => setTimeout(r, 300));
  const afterItem = (window.__pixexls.store.doc.referenceCollections[0] || { items: [] }).items.length;
  document.querySelector('[data-rc-del]')?.click();
  await new Promise((r) => setTimeout(r, 300));
  return { afterItem, cols: (window.__pixexls.store.doc.referenceCollections || []).length };
});
check('والحذف شغال (المرجع ثم المجموعة)', cleaned.afterItem === 0 && cleaned.cols === 0, JSON.stringify(cleaned));

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));
await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
