// Data migration (req. 273): the stored data has a version, old data is upgraded on open, the person
// is told, and nothing is deleted.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

// 1) A device that has never run the migration, with data in the old shape.
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await page.setViewport({ width: 390, height: 844, isMobile: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => {
  localStorage.removeItem('pixexls.dataVersion');
  localStorage.removeItem('pixexls.lastMigration');
  // Old shape: the log is not an array, and the permissions hold junk values.
  localStorage.setItem('pixexls.approvals.v1', JSON.stringify({ levels: { geometry: 'risky' }, log: 'old-log' }));
  localStorage.setItem('pixexls.aiPermissions.v1', JSON.stringify({ readDesign: true, externalText: 'yes-please' }));
});
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(1200);

const after = await page.evaluate(() => {
  const banner = document.querySelector('#migration-banner');
  return {
    banner: banner ? banner.textContent.replace(/\s+/g, ' ').trim() : '',
    version: localStorage.getItem('pixexls.dataVersion'),
    last: localStorage.getItem('pixexls.lastMigration'),
    approvals: JSON.parse(localStorage.getItem('pixexls.approvals.v1') || '{}'),
    perms: JSON.parse(localStorage.getItem('pixexls.aiPermissions.v1') || '{}')
  };
});
check('الترحيل اشتغل عند الفتح', after.version === '2' && !!after.last, JSON.stringify({ v: after.version, last: !!after.last }));
check('وقال للمستخدم إن البيانات اتحدّثت', /اتحدّثت|moved/.test(after.banner), after.banner.slice(0, 90));
check('وضمان «مفيش حاجة اتمسحت» مكتوب', /اتمسحت|deleted/.test(after.banner));
check('السجل القديم اتعمّر من غير ما يضيع', Array.isArray(after.approvals.log) && after.approvals.levels.geometry === 'risky', JSON.stringify(after.approvals));
check('وقيمة الصلاحية الغلط اتشالت والباقي فضل', after.perms.readDesign === true && after.perms.externalText === undefined, JSON.stringify(after.perms));

const dismissed = await page.evaluate(async () => {
  document.querySelector('#mig-ok')?.click();
  await new Promise((r) => setTimeout(r, 300));
  return !document.querySelector('#migration-banner');
});
check('الإشعار بيتقفل', dismissed === true);

const again = await page.evaluate(async () => {
  localStorage.removeItem('pixexls.dataVersion');
  const { migrateData, dataVersion } = await import(new URL('js/engines/data-migrations.js', location.href).href);
  const first = migrateData();
  const second = migrateData();
  return { first: first.changed, second: second.changed, version: dataVersion() };
});
check('الترحيل مش بيتكرر على نفس الجهاز', again.first === true && again.second === false && again.version === 2, JSON.stringify(again));

const panel = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('settingsIO');
  await new Promise((r) => setTimeout(r, 600));
  const body = document.querySelector('.sheet-body');
  const state = () => body.querySelector('#st-migrate-state')?.textContent?.trim() || '';
  body.querySelector('#st-migrate')?.click();
  await new Promise((r) => setTimeout(r, 500));
  const body2 = document.querySelector('.sheet-body');
  return {
    text: body.textContent,
    hasButton: !!body.querySelector('#st-migrate'),
    state: body2.querySelector('#st-migrate-state')?.textContent?.trim() || state()
  };
});
check('لوحة الإعدادات بتعرض نسخة البيانات', /نسخة البيانات|Saved data version/.test(panel.text) && panel.hasButton, 'ok');
check('والزرار بيقول إن مفيش حاجة محتاجة ترحيل', /النسخة 2|version 2/.test(panel.state), panel.state.slice(0, 80));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => { await window.__pixexls.shell.ui.openSheet('settingsIO'); });
await wait(400);
await page.screenshot({ path: '/tmp/e2e274-migration.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
