// Multi-page snapshots E2E: a snapshot taken while page 2 is open must keep page 1's artwork on
// page 1, and the page index must survive save → reopen. The old modelDoc wrote the live layers
// into page 0 whatever page you were on.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile168-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const snap = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const de = await import(new URL('js/engines/document-engine.js', document.baseURI).href);
  const name = (l) => l.name;
  // page 1
  s.addLayer('text');
  s.updateLayer(s.active.id, { name: 'عنوان-١' }, { coalesce: false });
  s.addPage({ name: 'الغلاف' });
  s.addLayer('text');
  s.updateLayer(s.active.id, { name: 'عنوان-٢' }, { coalesce: false });
  s.addPage({ name: 'الخلفي' });
  s.addLayer('text');
  s.updateLayer(s.active.id, { name: 'عنوان-٣' }, { coalesce: false });
  s.snapshotActivePage();
  const liveNames = s.doc.layers.map(name);
  const model = de.modelDoc(s.doc);
  const pagesNames = (model.pages || []).map((p) => (p.layers || []).map(name).filter((n) => /عنوان/.test(n)));
  return {
    activePage: s.doc.activePage,
    liveNames,
    modelActive: model.activePage,
    pagesNames,
    page0HasPage3: (pagesNames[0] || []).includes('عنوان-٣')
  };
});
check('إحنا فعلاً على الصفحة ٣', snap.activePage === 2, String(snap.activePage));
check('اللقطة بتقول إن الصفحة المفتوحة هي ٣', snap.modelActive === 2, String(snap.modelActive));
check('كل صفحة في اللقطة شايلة طبقاتها هي', snap.pagesNames[0].includes('عنوان-١') && snap.pagesNames[1].includes('عنوان-٢') && snap.pagesNames[2].includes('عنوان-٣'), JSON.stringify(snap.pagesNames));
check('مفيش تسريب: صفحة ١ مش واخدة عنوان الصفحة ٣', snap.page0HasPage3 === false, '');

const round = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const de = await import(new URL('js/engines/document-engine.js', document.baseURI).href);
  const model = JSON.parse(JSON.stringify(de.modelDoc(s.doc)));
  const back = de.validateDocument(model);
  s.setDocument(back);
  const namesNow = s.doc.layers.map((l) => l.name).filter((n) => /عنوان/.test(n));
  const active = s.doc.activePage;
  const perPage = s.ensurePages().map((p) => (p.layers || []).map((l) => l.name).filter((n) => /عنوان/.test(n)));
  s.switchPage(0);
  const pageOne = s.doc.layers.map((l) => l.name).filter((n) => /عنوان/.test(n));
  s.switchPage(1);
  const pageTwo = s.doc.layers.map((l) => l.name).filter((n) => /عنوان/.test(n));
  return { active, namesNow, perPage, pageOne, pageTwo, count: s.pageCount() };
});
check('بعد الحفظ والفتح إحنا لسه على نفس الصفحة', round.active === 2, String(round.active));
check('والصفحة المفتوحة شايلة عنوانها', round.namesNow.join(',') === 'عنوان-٣', round.namesNow.join(','));
check('والتلات صفحات لسه منفصلين', round.count === 3 && round.pageOne.join(',') === 'عنوان-١' && round.pageTwo.join(',') === 'عنوان-٢', `١:${round.pageOne} · ٢:${round.pageTwo}`);

const undo = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.switchPage(2);
  s.addLayer('shape');
  const before = s.ensurePages().map((p) => (p.layers || []).length);
  s.undo();
  const after = s.ensurePages().map((p) => (p.layers || []).length);
  const pageOneNames = s.ensurePages()[0].layers.map((l) => l.name).filter((n) => /عنوان/.test(n));
  return { before, after, pageOneNames, active: s.doc.activePage };
});
check('التراجع شال الطبقة الزيادة بس', undo.after[2] === undo.before[2] - 1, `${undo.before[2]} → ${undo.after[2]}`);
check('وما لمسش الصفحة الأولى', undo.pageOneNames.join(',') === 'عنوان-١', undo.pageOneNames.join(','));

// the real thing: autosave, then a full reload of the page
await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.switchPage(1);
  s.addLayer('text');
  s.updateLayer(s.active.id, { name: 'بعد-الريفريش' }, { coalesce: false });
  await s.saveProject();
});
await wait(1200);
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(1200);
const reloaded = await page.evaluate(() => {
  const s = window.__pixexls.store;
  return {
    pages: s.pageCount(),
    active: s.doc.activePage,
    names: s.doc.layers.map((l) => l.name),
    perPage: s.ensurePages().map((p) => (p.layers || []).length)
  };
});
check('بعد ريفريش حقيقي الصفحات لسه ٣', reloaded.pages === 3, `${reloaded.pages} صفحات · طبقات ${reloaded.perPage.join('/')}`);
check('والريفريش بيفتح نفس الصفحة اللي كنت عليها', reloaded.active === 1 && reloaded.names.includes('بعد-الريفريش'), `صفحة ${reloaded.active} · ${reloaded.names.join(',')}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
