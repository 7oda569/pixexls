// AI permissions (req. 308): three powers, each enforced where the call happens, and a refusal that
// explains itself instead of failing quietly.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await page.setViewport({ width: 390, height: 844, isMobile: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(600);

const panel = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('aiPermissions');
  await new Promise((r) => setTimeout(r, 500));
  const body = document.querySelector('.sheet-body');
  const caps = [...body.querySelectorAll('[data-cap]')].map((b) => ({ id: b.dataset.cap, on: b.checked, locked: b.disabled }));
  return { title: document.querySelector('#sheet-title')?.textContent?.trim() || '', caps, text: body.textContent };
});
check('لوحة صلاحيات الـAI بتفتح', panel.title.includes('صلاحيات') && panel.caps.length === 4, JSON.stringify(panel.caps));
const byId = Object.fromEntries(panel.caps.map((c) => [c.id, c]));
check('الافتراضي: قراءة التصميم مفتوحة والنص الخارجي مقفول', byId.readDesign?.on === true && byId.externalText?.on === false, JSON.stringify(byId));
check('والتعديل مقفول كزرار لأنه محكوم بالمراجعة', byId.writeDesign?.locked === true && byId.writeDesign?.on === true);
check('واللوحة بتقول المفتاح فين', /مفتاح|key/i.test(panel.text), panel.text.replace(/\s+/g, ' ').slice(0, 80));

const blocked = await page.evaluate(async () => {
  const { setPermission } = await import(new URL('js/engines/ai-permissions.js', location.href).href);
  setPermission('externalImage', false);
  const { generateImage } = await import(new URL('js/engines/ai-engine.js', location.href).href);
  const img = await generateImage('قطة على شباك');
  const { generateText } = await import(new URL('js/engines/text-provider.js', location.href).href);
  const txt = await generateText('describe', { doc: window.__pixexls.store.doc });
  return { img: img.reason, txt: txt.reason };
});
check('إقفال الصور بيمنع التوليد قبل أي طلب', blocked.img === 'permissionDenied', String(blocked.img));
check('وإقفال النص بيمنع المزوّد الخارجي', blocked.txt === 'permissionDenied', String(blocked.txt));

const orchestrator = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  await window.__pixexls.shell.ui.openSheet('orchestrator');
  await new Promise((r) => setTimeout(r, 400));
  document.querySelector('[data-goal="visual"]').click();
  await new Promise((r) => setTimeout(r, 250));
  document.querySelector('#orc-run').click();
  await new Promise((r) => setTimeout(r, 6000));
  return {
    states: [...document.querySelectorAll('[data-state]')].map((s) => s.textContent.trim()),
    out: document.querySelector('#orc-out')?.textContent?.trim() || '',
    state: document.querySelector('#orc-state')?.textContent?.trim() || ''
  };
});
check('المنسّق بيمتنع ويقول السبب بدل ما يفشل بصمت', /مقفول|switched off|permission/i.test(orchestrator.out), orchestrator.out.replace(/\s+/g, ' ').slice(-110));
check('والخطة بتوقف عند الخطوة الممنوعة', /وقفت/.test(orchestrator.state), orchestrator.state.slice(0, 70));

const readOff = await page.evaluate(async () => {
  const { setPermission } = await import(new URL('js/engines/ai-permissions.js', location.href).href);
  setPermission('readDesign', false);
  await window.__pixexls.shell.ui.openSheet('orchestrator');
  await new Promise((r) => setTimeout(r, 400));
  document.querySelector('[data-goal="fix"]').click();
  await new Promise((r) => setTimeout(r, 250));
  document.querySelector('#orc-run').click();
  await new Promise((r) => setTimeout(r, 3000));
  const out = document.querySelector('#orc-out')?.textContent?.trim() || '';
  setPermission('readDesign', true);
  setPermission('externalImage', true);
  return out;
});
check('إقفال قراءة التصميم بيمنع المحلّل ويقول السبب', /قراءة التصميم مقفولة/.test(readOff), readOff.slice(0, 90));

const restored = await page.evaluate(async () => {
  const { getPermissions } = await import(new URL('js/engines/ai-permissions.js', location.href).href);
  return getPermissions();
});
check('الصلاحيات اتحفظت على الجهاز', restored.readDesign === true && restored.externalImage === true, JSON.stringify(restored));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => { await window.__pixexls.shell.ui.openSheet('aiPermissions'); });
await wait(500);
await page.screenshot({ path: '/tmp/e2e273-permissions.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
