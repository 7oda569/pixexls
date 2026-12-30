// «ملف › مستند جديد» must open the dialog. Reported dead in a long audit session; this test presses
// the menu with real mouse clicks on the published build so the claim stays checked.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
const errs=[]; p.on('pageerror', e=>errs.push(String(e).slice(0,150)));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(BASE + '/', { waitUntil: 'load' });
await p.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2200));
// open the File menu with a real click
const fileBtn = await p.evaluate(() => {
  const b = [...document.querySelectorAll('#menubar-menus button')].find(x => /ملف|File/.test(x.textContent));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width/2, y: r.top + r.height/2, text: b.textContent.trim() };
});
const results = [];
const check = (n, ok, d='') => { results.push(ok); console.log(`${ok?'PASS':'FAIL'}  ${n}${d?' — '+d:''}`); };
check('the File menu button is on screen', !!fileBtn && fileBtn.y > 0, JSON.stringify(fileBtn));
if (fileBtn) { await p.mouse.click(fileBtn.x, fileBtn.y); await new Promise(r=>setTimeout(r,600)); }
const item = await p.evaluate(() => {
  const it = [...document.querySelectorAll('[role="menuitem"], .menu-item, .dropdown button, .menu-pop button, #menubar-menus button')].find(x => /مستند جديد|New document/.test(x.textContent));
  if (!it) return null;
  const r = it.getBoundingClientRect();
  return { x: r.left + r.width/2, y: r.top + r.height/2, text: it.textContent.trim(), h: Math.round(r.height) };
});
check('«مستند جديد» is a real row in the menu', !!item && item.h > 10, JSON.stringify(item));
if (item) { await p.mouse.click(item.x, item.y); await new Promise(r=>setTimeout(r,900)); }
const st = await p.evaluate(() => {
  const m = document.getElementById('newdoc-modal');
  return { modal: m ? { display: getComputedStyle(m).display, h: Math.round(m.getBoundingClientRect().height), vis: getComputedStyle(m).visibility, op: getComputedStyle(m).opacity } : 'absent' };
});
check('pressing it opens the new-document dialog', st.modal !== 'absent' && st.modal.display !== 'none' && st.modal.h > 200, JSON.stringify(st));
check('no page errors', errs.length === 0, errs.slice(0,2).join(' | '));
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exitCode = results.every(Boolean) ? 0 : 1;
await b.close();
