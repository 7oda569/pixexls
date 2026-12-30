// Workspace profiles (req. 155): a named panel arrangement that actually rearranges the editor, keeps
// across a reload, and can be saved, updated and deleted by the user. Applying must change the docks
// on screen — not just write a value into storage.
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
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await page.evaluate(() => { document.getElementById('first-run')?.remove(); localStorage.removeItem('pixexls.workspaces.v1'); localStorage.removeItem('pixexls.layout'); });

const opened = await page.evaluate(async () => {
  const help = [...document.querySelectorAll('button')].find((b) => /^مساعدة$/.test((b.textContent || '').trim()));
  help.click();
  await new Promise((r) => setTimeout(r, 400));
  const item = [...document.querySelectorAll('button, [role="menuitem"]')].find((b) => /مساحات العمل/.test(b.textContent || ''));
  if (!item) return 'no-item';
  item.click();
  await new Promise((r) => setTimeout(r, 700));
  return document.getElementById('sheet')?.hidden === false ? 'open' : 'closed';
});
check('اللوحة بتفتح من قائمة مساعدة', opened === 'open', opened);

const builtins = await page.evaluate(() => [...document.querySelectorAll('#wp-builtin [data-wp-row]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
check('فيها مساحات جاهزة', builtins.length >= 3, `${builtins.length} مساحة`);

// Apply "video" (timeline at the bottom) and confirm the editor really changed.
const applied = await page.evaluate(async () => {
  const row = [...document.querySelectorAll('#wp-builtin [data-wp-row]')].find((r) => /فيديو/.test(r.textContent));
  row.querySelector('[data-wp-apply]').click();
  await new Promise((r) => setTimeout(r, 500));
  const bottomTab = [...document.querySelectorAll('#bottom-tabs [data-btab]')].find((b) => b.classList.contains('active'));
  return {
    docked: window.__pixexls.shell.docked.bottom,
    activeTab: bottomTab ? bottomTab.dataset.btab : null,
    stored: JSON.parse(localStorage.getItem('pixexls.layout') || '{}').bottom,
    here: [...document.querySelectorAll('#wp-builtin [data-wp-here]')].map((b) => b.textContent.trim()).filter(Boolean)
  };
});
check('«طبّق» بيغيّر اللوحة السفلية فعلًا', applied.docked === 'timeline' && applied.activeTab === 'timeline', JSON.stringify(applied));
check('والترتيب بيتحفظ للتشغيل الجاي', applied.stored === 'timeline', applied.stored);
check('واللوحة بتقول «إنت هنا» على المساحة المطبقة', applied.here.includes('إنت هنا'), applied.here.join(' · '));

// Save the current arrangement as a new named workspace, then delete it.
const saved = await page.evaluate(async () => {
  document.querySelector('#wp-name').value = 'شغلي';
  document.querySelector('#wp-save').click();
  await new Promise((r) => setTimeout(r, 400));
  const rows = [...document.querySelectorAll('#wp-mine [data-wp-row]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
  return { rows, msg: document.querySelector('#wp-msg')?.textContent || '', stored: JSON.parse(localStorage.getItem('pixexls.workspaces.v1') || '[]').length };
});
check('بيتحفظ باسم من عند المستخدم', saved.stored === 1 && saved.rows.some((r) => /شغلي/.test(r)), saved.msg.slice(0, 60));

const dup = await page.evaluate(async () => {
  document.querySelector('#wp-name').value = 'شغلي';
  document.querySelector('#wp-save').click();
  await new Promise((r) => setTimeout(r, 300));
  return { msg: document.querySelector('#wp-msg')?.textContent || '', count: JSON.parse(localStorage.getItem('pixexls.workspaces.v1') || '[]').length };
});
check('نفس الاسم مبيتكررش', dup.count === 1 && /الاسم ده/.test(dup.msg), dup.msg.slice(0, 70));

const del = await page.evaluate(async () => {
  const row = [...document.querySelectorAll('#wp-mine [data-wp-row]')].find((r) => /شغلي/.test(r.textContent));
  row.querySelector('[data-wp-delete]').click();
  await new Promise((r) => setTimeout(r, 300));
  return JSON.parse(localStorage.getItem('pixexls.workspaces.v1') || '[]').length;
});
check('وبيتحذف', del === 0);

// A reload keeps the applied layout: that is the whole point of a workspace.
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await wait(800);
const after = await page.evaluate(() => window.__pixexls.shell.docked.bottom);
check('بعد الـreload الترتيب لسه زي ما هو', after === 'timeline', after);

const clipped = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('workspaces');
  await new Promise((r) => setTimeout(r, 700));
  return [...document.querySelectorAll('#sheet button')].filter((b) => (b.textContent || '').trim() && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim());
});
check('مفيش نص زرار مقطوع', clipped.length === 0, clipped.join(' · '));

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));
await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
