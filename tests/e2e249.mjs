// Panel error boundary (req. 274): a panel that throws must explain itself inside the panel, offer a
// retry and a way to the guide, and leave the app alive — never a blank sheet.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(600);

const broken = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  const saved = store.doc.layers;
  store.doc.layers = null; // a corrupt document: the layers panel cannot render from it
  let threw = null;
  try { await shell.ui.openSheet('layers'); } catch (e) { threw = String(e && e.message || e); }
  await new Promise((r) => setTimeout(r, 400));
  const body = document.querySelector('#sheet-body');
  const out = {
    threw,
    open: !document.querySelector('#sheet')?.hidden,
    title: document.querySelector('#sheet-title')?.textContent?.trim() || '',
    text: body?.textContent?.trim().slice(0, 120) || '',
    hasRetry: !!document.querySelector('#pe-retry'),
    hasGuide: !!document.querySelector('#pe-guide'),
    hasClose: !!document.querySelector('#pe-close')
  };
  store.doc.layers = saved;
  return out;
});
check('اللوحة اللي بتوقع بتشرح نفسها جوه اللوحة', broken.open && broken.hasRetry && broken.hasGuide && broken.hasClose, JSON.stringify(broken));
check('الرسالة بتقول إن الشغل محفوظ', /محفوظ/.test(broken.text), broken.text.slice(0, 60));

const retried = await page.evaluate(async () => {
  document.querySelector('#pe-retry')?.click();
  await new Promise((r) => setTimeout(r, 700));
  return { title: document.querySelector('#sheet-title')?.textContent?.trim() || '', hasRetry: !!document.querySelector('#pe-retry'), body: (document.querySelector('#sheet-body')?.textContent || '').trim().length };
});
check('«حاول تاني» بيرجّع اللوحة شغالة بعد ما السبب اتصلح', !retried.hasRetry && retried.body > 20, JSON.stringify(retried));

const guide = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  const saved = store.doc.layers;
  store.doc.layers = null;
  await shell.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 300));
  document.querySelector('#pe-guide')?.click();
  for (let i = 0; i < 30 && !document.querySelector('#guide-list'); i += 1) await new Promise((r) => setTimeout(r, 100));
  const out = { guide: !!document.querySelector('#guide-list'), title: document.querySelector('#sheet-title')?.textContent?.trim() };
  store.doc.layers = saved;
  shell.ui.closeSheet?.();
  return out;
});
check('«افتح دليل المستخدم» بيوصل للدليل', guide.guide, JSON.stringify(guide));

const alive = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  await shell.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 500));
  const ok = !!document.querySelector('#sheet-body')?.textContent?.trim();
  const l = store.addLayer('shape', { name: 'بعد الخطأ' });
  shell.ui.closeSheet?.();
  return { panel: ok, layers: store.doc.layers.length, added: !!l };
});
check('البرنامج لسه شغال بعد اللوحة اللي وقعت', alive.panel && alive.added, JSON.stringify(alive));
check('مفيش أخطاء صفحة غير متوقعة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  window.__savedLayers = store.doc.layers;
  store.doc.layers = null;
  await shell.ui.openSheet('layers');
});
await wait(400);
await page.screenshot({ path: '/tmp/e2e249-panel-error.png' });
await page.evaluate(() => { const { store, shell } = window.__pixexls; store.doc.layers = window.__savedLayers; shell.ui.closeSheet?.(); });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
