// Architecture decisions (req. 266): every record carries context, the decision, the rejected
// alternative and a cost — and the panel shows them, searchable and filterable.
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

const data = await page.evaluate(async () => {
  const A = await import(new URL('js/engines/adr.js', location.href).href);
  return {
    count: A.ADRS.length,
    complete: A.ADRS.every((a) => a.id && a.date && a.status && a.title && a.context && a.decision && a.alternatives && a.cost),
    ids: A.ADRS.map((a) => a.id),
    dated: A.ADRS.every((a) => /^\d{4}-\d{2}-\d{2}$/.test(a.date)),
    searched: A.search('ثيم').map((a) => a.id),
    none: A.search('حاجة-مش-موجودة').length
  };
});
check('كل قرار فيه سياق وقرار وبديل مرفوض وتمن', data.complete && data.count >= 10, `${data.count} قرار`);
check('وكل قرار ليه معرّف وتاريخ', new Set(data.ids).size === data.count && data.dated, data.ids.slice(0, 3).join(', '));
check('البحث بيلاقي القرارات بالكلمة', data.searched.length >= 1, data.searched.join(','));
check('والبحث عن كلمة مش موجودة بيرجع صفر', data.none === 0, String(data.none));

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('adr');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const rows = [...body.querySelectorAll('[data-adr]')];
  const first = rows[0]?.textContent || '';
  const firstFull = first.replace(/\s+/g, ' ');
  const input = body.querySelector('#adr-q');
  input.value = 'إضافات';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  const filtered = [...body.querySelectorAll('[data-adr]')].length;
  const state = body.querySelector('#adr-state')?.textContent?.trim() || '';
  input.value = '';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  const all = [...body.querySelectorAll('[data-adr]')].length;
  return { rows: rows.length, first: firstFull.slice(0, 160), full: firstFull, filtered, state, all };
});
check('اللوحة بتعرض كل القرارات', panel.rows >= 10 && panel.all === panel.rows, `${panel.rows}`);
check('وكل قرار فيه الأربع خانات في الواجهة', ['السياق', 'القرار', 'البديل المرفوض', 'التمن'].every((k) => panel.full.includes(k)), panel.first);
check('والبحث في الواجهة بيقلّل النتايج', panel.filtered >= 1 && panel.filtered < panel.all && /\d/.test(panel.state), `${panel.filtered}/${panel.all} · ${panel.state}`);

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'adr';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«adr» في البحث بيلاقي السجل', search.some((l) => /القرارات الهندسية/.test(l)), search.join(' | '));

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
