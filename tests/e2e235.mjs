// Document tabs (req. 157): two projects open, switched without a reload, nothing lost.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 880 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(700);

// A marker on the page object: if a switch reloaded the page, it disappears.
await page.evaluate(() => { window.__noReload = 'alive'; });

const start = await page.evaluate(() => {
  const tabs = window.__pixexls.shell.docTabs;
  return { count: tabs?.tabs().length, name: window.__pixexls.store.doc.name, strip: !!document.getElementById('doc-tabs') };
});
check('شريط التبويبات موجود وفيه تاب واحد للتصميم الحالي', start.strip && start.count === 1, JSON.stringify(start));

// Name the first project, then make a second one and put something in it.
const two = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  store.doc.name = 'مشروع أ';
  store.commit('rename', { coalesce: false });
  await shell.docTabs.newTab();
  store.doc.name = 'مشروع ب';
  const l = store.addLayer('shape', { name: 'مربع ب', shape: 'rect' });
  store.updateLayer(l.id, { x: 60, y: 60, w: 240, h: 180, fill: '#4fd1c5' }, { label: 'b', coalesce: false });
  await store.saveProject();
  return { count: shell.docTabs.tabs().length, active: shell.docTabs.active(), names: shell.docTabs.tabs().map((t) => t.name), layers: store.doc.layers.length };
});
check('تاب تاني اتفتح من غير ريلود', two.count === 2 && two.names.includes('مشروع ب'), JSON.stringify(two.names));

const back = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  const first = shell.docTabs.tabs()[0];
  await shell.docTabs.switchTo(first.id);
  await new Promise((r) => setTimeout(r, 400));
  return { name: store.doc.name, id: store.doc.id, firstId: first.id, marker: window.__noReload, layers: store.doc.layers.length, active: shell.docTabs.active() };
});
check('الرجوع للتاب الأول من غير ما الصفحة تتعمل ريلود', back.marker === 'alive', `marker=${back.marker}`);
check('الرجوع رجّع المشروع الأول بمحتواه', back.name === 'مشروع أ' && back.id === back.firstId, `${back.name} · ${back.id} · طبقات ${back.layers}`);

// Work done in the first tab must survive a round trip to the second and back.
const roundTrip = await page.evaluate(async () => {
  const { store, shell } = window.__pixexls;
  const l = store.addLayer('text', { name: 'نص في أ' });
  store.updateLayer(l.id, { x: 100, y: 500, w: 600, h: 120, text: 'شغل في أ', fontSize: 64, fill: '#ffffff' }, { label: 'a-text', coalesce: false });
  await store.saveProject();
  const second = shell.docTabs.tabs()[1];
  await shell.docTabs.switchTo(second.id);
  await new Promise((r) => setTimeout(r, 350));
  const inB = { name: store.doc.name, hasText: store.doc.layers.some((x) => x.name === 'نص في أ') };
  const first = shell.docTabs.tabs()[0];
  await shell.docTabs.switchTo(first.id);
  await new Promise((r) => setTimeout(r, 350));
  return { inB, back: { name: store.doc.name, hasText: store.doc.layers.some((x) => x.name === 'نص في أ') }, tabs: shell.docTabs.tabs().length };
});
check('التنقل بين التابات مش بيخلط المستندات', roundTrip.inB.hasText === false && roundTrip.back.hasText === true, JSON.stringify(roundTrip.inB) + ' / ' + JSON.stringify(roundTrip.back));

const closed = await page.evaluate(async () => {
  const { shell, store } = window.__pixexls;
  const second = shell.docTabs.tabs()[1];
  await shell.docTabs.closeTab(second.id);
  await new Promise((r) => setTimeout(r, 350));
  return { tabs: shell.docTabs.tabs().length, name: store.doc.name, marker: window.__noReload };
});
check('إغلاق تاب بيسيب تاب شغال', closed.tabs === 1 && closed.marker === 'alive', `${closed.tabs} تاب · ${closed.name}`);

await page.screenshot({ path: '/tmp/e2e235-tabs.png' });
if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
