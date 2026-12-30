// Decision history (req. 249): each step says what actually changed, the "why" note is kept with the
// step, a button restores that version, and the log exports. All read from the real undo stack.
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

// Two real steps with recognisable names, made through the store exactly like the UI does.
const setup = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.commit('pt-setup');
  store.commit('start');
  const text = store.addLayer('text', { name: 'عنوان السجل' });
  const shape = store.addLayer('shape', { name: 'شكل السجل' });
  const names = store.doc.layers.map((l) => l.name);
  return { depth: store.history.depth, names, hasText: !!text, hasShape: !!shape };
});
check('الخطوات الحقيقية بتتسجل', setup.depth >= 3 && setup.hasText && setup.hasShape, `${setup.depth} · ${setup.names.join('، ')}`);

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('decisions');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const rows = [...body.querySelectorAll('[data-dc-row]')];
  const newest = rows[0];
  const text = newest?.textContent || '';
  return { rows: rows.length, newestText: text, state: body.querySelector('#dc-state')?.textContent?.trim() || '', first: rows[0]?.dataset.dcRow };
});
check('اللوحة بتعرض كل خطوة', panel.rows >= 3, String(panel.rows));
check('والصف بيقول إيه اللي اتغير بالاسم', /شكل السجل/.test(panel.newestText), panel.newestText.slice(0, 90).replace(/\s+/g, ' '));

const note = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  const inp = body.querySelector('[data-dc-note]');
  inp.value = 'كبرت العنوان عشان يبان من بعيد';
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  const m = await import(new URL('js/engines/decision-log.js', location.href).href);
  const notes = m.loadNotes();
  const entries = m.buildLog(window.__pixexls.store);
  const md = m.toMarkdown(entries, notes, { 'text-value': 'تعديل نص' });
  return { saved: Object.values(notes).some((v) => /كبرت العنوان/.test(v)), inMd: /كبرت العنوان/.test(md), out: body.querySelector('#dc-out')?.textContent?.trim() || '' };
});
check('«ليه» بتتحفظ مع الخطوة', note.saved && /اتحفظت/.test(note.out), note.out);
check('والتصدير بيطلع الملاحظة جوّاه', note.inMd, String(note.inMd));

const restore = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const body = document.querySelector('.sheet-body');
  const before = store.doc.layers.length;
  const target = [...body.querySelectorAll('[data-dc-jump]')].find((b) => b.dataset.dcJump === '1');
  target?.click();
  await new Promise((r) => setTimeout(r, 700));
  return { before, after: store.doc.layers.length, out: body.querySelector('#dc-out')?.textContent?.trim() || '', activeRow: document.querySelector('[data-dc-row]')?.textContent?.slice(0, 20) };
});
check('وزرار الرجوع بيرجّع النسخة فعلًا', restore.after !== restore.before && /رجعت للنسخة/.test(restore.out), `${restore.before} → ${restore.after} · ${restore.out}`);

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'قرار';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«قرار» في البحث بيلاقي السجل', search.some((l) => /القرارات/.test(l)), search.join(' | '));

const dupes = await page.evaluate(() => {
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
});
check('مفيش معرّفات مكرّرة', dupes.length === 0, dupes.join(',') || 'none');
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');

console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
