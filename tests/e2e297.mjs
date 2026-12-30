// Knowledge versioning (req. 250): versions of the tokens/guides/document numbers, a real diff
// between consecutive versions, a restore that puts the knowledge back, and an export.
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

const engine = await page.evaluate(async () => {
  const kv = await import(new URL('js/engines/knowledge-versions.js', location.href).href);
  const store = window.__pixexls.store;
  localStorage.removeItem('px-knowledge-versions-v1');
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.addLayer('text', { name: 'عنوان' });
  store.addLayer('shape', { name: 'مستطيل' });
  store.doc.tokens = { base: 8, baseSource: 'measured', colours: [{ name: 'color-1', value: '#112233' }], type: [{ name: 'text-1', value: 32 }], spacing: [{ name: 'space-1', value: 8 }], radius: [{ name: 'radius-1', value: 12 }] };
  const first = kv.record(store, 'أول توكنز');
  const same = kv.record(store, 'من غير تغيير');
  store.doc.tokens.colours = [{ name: 'color-1', value: '#ff0000' }];
  const second = kv.record(store, 'غيّرت اللون الأساسي');
  const all = kv.list();
  const d = kv.diff(all[0].data, all[1].data);
  return { first, same, second, count: all.length, diff: d, ids: all.map((v) => v.id) };
});
check('النسخة بتتسجل لما المعرفة تتغير', engine.first.changed === true && engine.second.changed === true, `${engine.first.changed} / ${engine.second.changed}`);
check('ومفيش نسخة مكرّرة من غير تغيير', engine.same.changed === false && engine.count === 2, `count=${engine.count}`);
check('والفرق بيسمّي القسم اللي اتغير والقيم', engine.diff.some((x) => x.section === 'colours' && /#112233/.test(x.detail) && /#ff0000/.test(x.detail)), JSON.stringify(engine.diff).slice(0, 120));

const restore = await page.evaluate(async (id) => {
  const kv = await import(new URL('js/engines/knowledge-versions.js', location.href).href);
  const store = window.__pixexls.store;
  const before = store.doc.tokens.colours[0].value;
  const r = kv.restore(store, id);
  return { before, after: store.doc.tokens.colours[0].value, ok: r.ok };
}, engine.ids[0]);
check('وزرار الرجوع بيرجّع التوكنز القديمة', restore.ok && restore.after === '#112233' && restore.before === '#ff0000', `${restore.before} → ${restore.after}`);

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('knowledge');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const rows = [...body.querySelectorAll('[data-kv-row]')];
  const note = body.querySelector('#kv-note');
  note.value = 'نسخة من الواجهة';
  const before = rows.length;
  body.querySelector('#kv-save')?.click();
  await new Promise((r) => setTimeout(r, 600));
  const after = [...body.querySelectorAll('[data-kv-row]')].length;
  const out = body.querySelector('#kv-out')?.textContent?.trim() || '';
  const dup = body.querySelector('#kv-save');
  dup?.click();
  await new Promise((r) => setTimeout(r, 500));
  const out2 = body.querySelector('#kv-out')?.textContent?.trim() || '';
  const state = body.querySelector('#kv-state')?.textContent?.trim() || '';
  const hasDiff = /ألوان|مقاسات نص|مسافات|حواف|الوحدة/.test(body.querySelector('[data-kv-row]')?.textContent || '');
  return { before, after, out, out2, state, hasDiff };
});
check('اللوحة بتعرض النسخ', panel.before >= 2 && panel.hasDiff, `${panel.before} صف · diff=${panel.hasDiff}`);
check('وزرار النسخة بيضيف صف جديد', panel.after === panel.before + 1 && /اتحفظت نسخة جديدة/.test(panel.out), panel.out);
check('وضغطة تانية بتقول مفيش تغيير مش بتكرّر', /مفيش نسخة مكرّرة/.test(panel.out2), panel.out2);
check('وبيقول التوكنز الحالية بالعدد', /لون/.test(panel.state) && /\d/.test(panel.state), panel.state.slice(0, 80));

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'معرفة';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«معرفة» في البحث بيلاقي اللوحة', search.some((l) => /المعرفة/.test(l)), search.join(' | '));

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
