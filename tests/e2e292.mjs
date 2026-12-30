// Specialist design engines (reqs 68–74): seven profiles, each with a real spec applied to the
// document and an audit of what breaks its rules, with numbers.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

await page.evaluate(async () => {
  const store = window.__pixexls.store;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const W = store.doc.width, H = store.doc.height;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); g.fillStyle = '#111827'; g.fillRect(0, 0, W, H);
  store.addImageLayer(cv.toDataURL('image/png'), W, H, 'خلفية');
  store.addLayer('shape', { name: 'بلوك جوّه', shape: 'rect', fill: '#e8b464', radius: 16, w: 400, h: 300, x: 400, y: 400 });
  store.addLayer('text', { name: 'نص برّه', text: 'برّه', size: 10, x: 10, y: 10, w: 200, h: 40 });
  store.commit('de-setup');
  await new Promise((r) => setTimeout(r, 500));
});

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('engines');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const chips = [...body.querySelectorAll('[data-de]')].map((b) => b.textContent.trim());
  body.querySelector('[data-de="print"]')?.click();
  await new Promise((r) => setTimeout(r, 700));
  const spec = [...body.querySelectorAll('#de-spec li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  body.querySelector('#de-apply')?.click();
  await new Promise((r) => setTimeout(r, 800));
  const result = body.querySelector('#de-result')?.textContent?.trim() || '';
  const store = window.__pixexls.store;
  const doc = { w: store.doc.width, h: store.doc.height, margins: store.doc.margins, bleed: store.doc.bleed };
  const auditRows = [...body.querySelectorAll('#de-audit li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  const state = body.querySelector('#de-state')?.textContent?.trim() || '';
  return { chips, spec, result, doc, auditRows, state };
});
check('فيه ٧ محركات في اللوحة', panel.chips.length === 7, panel.chips.join(' | '));
check('محرك المطبوع بيوريّ مقاسه وهامشه وبليده', panel.spec.some((s) => /2480/.test(s) && /3508/.test(s)) && panel.spec.some((s) => /بليد|Bleed/.test(s) && /118/.test(s)) && panel.spec.some((s) => /mm/.test(s)), panel.spec.slice(0, 2).join(' | '));
check('«طبّق» غيّر مقاس المستند فعلًا', panel.doc.w === 2480 && panel.doc.h === 3508, `${panel.doc.w}×${panel.doc.h}`);
check('والهامش والبليد اتظبطوا على المستند', panel.doc.margins?.left === 236 && panel.doc.bleed?.top === 118, JSON.stringify({ m: panel.doc.margins?.left, b: panel.doc.bleed?.top }));
check('وبيقول المقاس القديم والجديد', /كان/.test(panel.result) && /2480/.test(panel.result), panel.result);
check('الفحص بيقول الطبقة اللي برّه الهامش بالرقم', panel.auditRows.some((r) => /نص برّه/.test(r) && /\d+px/.test(r)), panel.auditRows.filter((r) => /برّه/.test(r))[0] || panel.auditRows.join(' | '));
check('والحالة بتعدّ الخارج والطبقات', /\d/.test(panel.state) && /طبقة/.test(panel.state), panel.state);

const app = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  body.querySelector('[data-de="app"]')?.click();
  await new Promise((r) => setTimeout(r, 700));
  body.querySelector('#de-apply')?.click();
  await new Promise((r) => setTimeout(r, 800));
  const store = window.__pixexls.store;
  const auditRows = [...body.querySelectorAll('#de-audit li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  const result = body.querySelector('#de-result')?.textContent?.trim() || '';
  return { w: store.doc.width, h: store.doc.height, margins: store.doc.margins?.left, auditRows, result };
});
check('محرك التطبيق بيطبّق ٣٩٠×٨٤٤ بهامش ١٦', app.w === 390 && app.h === 844 && app.margins === 16, `${app.w}×${app.h} · ${app.margins}`);
check('وبعد التصغير الفحص بيكشف طبقات برّه الهامش', app.auditRows.filter((r) => /برّه الهامش/.test(r)).length >= 1, app.auditRows.filter((r) => /برّه الهامش/.test(r)).join(' | '));

const rules = await page.evaluate(async () => {
  const mod = await import(new URL('js/engines/design-profiles.js', location.href).href);
  const store = window.__pixexls.store;
  const a = mod.auditProfile(store.doc, 'app');
  const logo = mod.profileById('logo');
  const tech = mod.profileById('technical');
  return {
    ok: a.ok,
    sizeMatches: a.sizeMatches,
    artLayers: a.artLayers,
    outside: a.outside.length,
    reqs: mod.PROFILES.map((p) => p.req).join(','),
    logoSquare: logo.width === logo.height,
    techLandscape: tech.width > tech.height,
    physicalMm: Math.round((logo.width / logo.dpi) * 25.4)
  };
});
check('الفحص بيرجّع نتيجة متسقة مع المستند (الخلفية مش محسوبة شغل)', rules.ok && rules.sizeMatches === true && rules.artLayers === 2 && rules.outside === 2, JSON.stringify({ layers: rules.artLayers, outside: rules.outside }));
check('الأرقام ٦٨–٧٤ كلها موجودة ومفيش تكرار', rules.reqs === '68,69,70,71,72,73,74', rules.reqs);
check('المقاسات منطقية (شعار مربع · رسم فني أفقي · مقاس فعلي بالمم)', rules.logoSquare && rules.techLandscape && rules.physicalMm > 300, `logo ${rules.physicalMm}mm`);

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'شعار';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«شعار» في البحث بيلاقي المحركات', search.some((l) => /محركات/.test(l)), search.join(' | '));

const dupes = await page.evaluate(() => {
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
});
check('مفيش معرّفات مكرّرة', dupes.length === 0, dupes.slice(0, 4).join(','));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
