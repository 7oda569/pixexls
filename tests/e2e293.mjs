// Project safety (reqs 276, 281, 284, 285): the file spec and validator, a real checksum, format
// detection from the bytes, and the single-tab write lock.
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

// The engine, on inputs whose answers are known.
const engine = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/project-safety.js', location.href).href);
  const store = window.__pixexls.store;
  const project = m.buildProject(store.doc);
  const text = JSON.stringify(project);
  const good = m.validateProject(text);
  const tampered = JSON.parse(text);
  tampered.document.name = 'معدّل بإيدي';
  const bad = m.validateProject(JSON.stringify(tampered));
  const noSig = JSON.parse(text);
  delete noSig.integrity;
  const unsigned = m.validateProject(JSON.stringify(noSig));
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
  const json = new TextEncoder().encode(JSON.stringify({ hello: 1 }));
  const junk = new TextEncoder().encode('ده مش ملف ولا حاجة');
  const projectBytes = new TextEncoder().encode(text);
  return {
    checksum: project.integrity.checksum,
    good: { ok: good.ok, state: good.checksum, warnings: good.warnings.length },
    bad: { ok: bad.ok, state: bad.checksum, errors: bad.errors },
    unsigned: { ok: unsigned.ok, state: unsigned.checksum, warnings: unsigned.warnings.length },
    formats: {
      png: m.detectFormat(png).kind,
      pdf: m.detectFormat(pdf).kind,
      json: m.detectFormat(json).kind,
      project: m.detectFormat(projectBytes).kind,
      junk: m.detectFormat(junk).kind
    },
    specFields: m.SPEC.fields.length,
    specVersion: m.SPEC.version
  };
});
check('المواصفة فيها نسخة وحقول معروفة', engine.specVersion === 1 && engine.specFields === 6, `v${engine.specVersion} · ${engine.specFields} fields`);
check('الملف السليم بيعدّي والبصمة مطابقة', engine.good.ok === true && engine.good.state === 'match', JSON.stringify(engine.good));
check('لو المحتوى اتعدّل البصمة بتكشفه', engine.bad.ok === false && engine.bad.state === 'mismatch', engine.bad.errors[0]?.slice(0, 60));
check('ولو مفيش بصمة بيقول تحذير مش «سليم» بصمت', engine.unsigned.state === 'absent' && engine.unsigned.warnings > 0, JSON.stringify(engine.unsigned));
check('كشف الصيغة من البايتات (PNG · PDF · JSON · مشروع · مجهول)', engine.formats.png === 'png' && engine.formats.pdf === 'pdf' && engine.formats.json === 'json' && engine.formats.project === 'project' && engine.formats.junk === 'unknown', JSON.stringify(engine.formats));

const lock = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/project-safety.js', location.href).href);
  const a = await m.acquireLock('tab-a');
  const b = await m.acquireLock('tab-b');
  const released = m.releaseLock('tab-a');
  const after = m.lockStatus();
  return { a: a.ok, aVia: a.via, b: b.ok, bHolder: b.holder, released: released.released, after: after.held };
});
check('القفل بيتاخد مرة واحدة بس', lock.a === true && lock.b === false, `${lock.aVia} · b ok=${lock.b} (${lock.bHolder})`);
check('وبيتساب فعلًا', lock.released === true && lock.after === false, JSON.stringify(lock));

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('projectSafety');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const specRows = [...body.querySelectorAll('#ps-spec li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  body.querySelector('#ps-check')?.click();
  await new Promise((r) => setTimeout(r, 900));
  const resultRows = [...body.querySelectorAll('#ps-result li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  const state = body.querySelector('#ps-state')?.textContent?.trim() || '';
  return { specRows, resultRows, state };
});
check('اللوحة بتعرض المواصفة بحقولها', panel.specRows.length === 6 && panel.specRows.some((r) => /integrity/.test(r)), panel.specRows[0]?.slice(0, 60));
check('وفحص المشروع بيطلع بصمة مطابقة بالرقم', panel.resultRows.some((r) => /البصمة/.test(r) && /[0-9a-f]{8}/.test(r) && /مطابقة/.test(r)), panel.resultRows[0]);
check('وبيقول النتيجة بكلام', /سليم|خطأ/.test(panel.state), panel.state);

const fileTest = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  const dt = new DataTransfer();
  dt.items.add(new File([png], 'اسم-مضلل.json', { type: 'application/json' }));
  const input = body.querySelector('#ps-file');
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 800));
  const rows = [...body.querySelectorAll('#ps-result li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  const state = body.querySelector('#ps-state')?.textContent?.trim() || '';
  return { rows, state };
});
check('الملف بيتعرف من بايتاته مش من اسمه', /PNG/.test(fileTest.rows[0] || '') && /png/.test(fileTest.rows[0] || ''), fileTest.rows[0]);

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'بصمة';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«بصمة» في البحث بيلاقي اللوحة', search.some((l) => /سلامة/.test(l)), search.join(' | '));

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
