// Knowledge base updates (req. 413): the check must catch a design that moved past the recorded version,
// and a release document that stopped mentioning the running version — and the record button must fix
// the first one.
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
await page.evaluate(() => { document.getElementById('first-run')?.remove(); localStorage.removeItem('px-knowledge-versions-v1'); });

const opened = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('knowledgeUpdates');
  await new Promise((r) => setTimeout(r, 1800));
  const rows = [...document.querySelectorAll('[data-ku-row]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
  return { open: document.getElementById('sheet')?.hidden === false, state: document.querySelector('#ku-state')?.textContent || '', rows };
});
check('اللوحة بتفتح وب تفحص', opened.open && opened.rows.length === 3, opened.state.slice(0, 90));
check('من غير نسخة معرفة: بيقول «ورا»', opened.rows.some((r) => /نسخة المعرفة/.test(r) && /ورا/.test(r)), opened.rows[0]?.slice(0, 70));

// Record a version, then change the design: the check has to notice.
const afterRecord = await page.evaluate(async () => {
  document.querySelector('#ku-record').click();
  await new Promise((r) => setTimeout(r, 1500));
  const rows = [...document.querySelectorAll('[data-ku-row]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
  return { rows, state: document.querySelector('#ku-state')?.textContent || '' };
});
check('بعد التسجيل: نسخة المعرفة محدّثة', afterRecord.rows.some((r) => /نسخة المعرفة/.test(r) && /محدّث/.test(r)), afterRecord.state.slice(0, 80));

const afterEdit = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  // The recorded knowledge is the design's rules (tokens, guides, the document's own numbers), not every
  // layer edit — those live in the decision log. So the change has to touch a guide.
  s.doc.guides = [...(s.doc.guides || []), { id: 'g-test', axis: 'x', pos: 240 }];
  s.commit('دليل جديد بعد النسخة');
  document.querySelector('#ku-check').click();
  await new Promise((r) => setTimeout(r, 1500));
  return [...document.querySelectorAll('[data-ku-row]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
});
check('تعديل التصميم بيخليها «ورا» تاني', afterEdit.some((r) => /نسخة المعرفة/.test(r) && /ورا/.test(r) && /حاجة/.test(r)), afterEdit.find((r) => /نسخة المعرفة/.test(r))?.slice(0, 80));

// Documents: STATUS/CHANGELOG must mention the running version, otherwise they are reported as behind.
const docs = await page.evaluate(async () => {
  const { VERSION } = await import(new URL('js/core/status.js', document.baseURI).href);
  const res = await fetch(`docs/STATUS.md?v=${Date.now()}`, { cache: 'no-store' });
  const text = await res.text();
  return { version: VERSION, mentions: text.includes(VERSION) };
});
check('فحص المستندات بيقارن بنسخة البرنامج الحالية', docs.mentions === true, `${docs.version}`);

const openDocs = await page.evaluate(async () => {
  const btn = document.querySelector('[data-ku-open="docsHub"]');
  btn?.click();
  await new Promise((r) => setTimeout(r, 1200));
  return /مركز المساعدة والتوثيق/.test(document.querySelector('#sheet')?.innerText || '');
});
check('«افتح المستندات» بيودّي لمركز المساعدة', openDocs === true);

const clipped = await page.evaluate(() => [...document.querySelectorAll('#sheet button')].filter((b) => (b.textContent || '').trim() && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()));
check('مفيش نص زرار مقطوع', clipped.length === 0, clipped.join(' · '));
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));

await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
