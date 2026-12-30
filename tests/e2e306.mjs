// Performance budgets (req. 257): measured in the running browser, shown against a limit, and a
// budget that is exceeded must show as failed rather than quietly pass.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-precise-memory-info'] });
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
  const P = await import(new URL('js/engines/perf-budget.js', location.href).href);
  const v = P.measure();
  const rows = P.evaluate(v);
  // A deliberately impossible budget must fail, not pass.
  const strict = P.evaluate(v, [{ id: 'first-paint-bytes', label: 'x', unit: 'KB', limit: 1, why: '' }]);
  return { values: v, rows, strict, ids: P.BUDGETS.map((b) => b.id) };
});
check('القياس بيرجّع أرقام حقيقية', typeof engine.values['first-paint-bytes'] === 'number' && engine.values['first-paint-bytes'] > 0, JSON.stringify(engine.values).slice(0, 140));
check('كل ميزانية ليها قيمة أو سبب إنها مش مقاسة', engine.rows.every((r) => r.value !== null || r.pass === null), engine.rows.map((r) => `${r.id}:${r.value}`).join(' · '));
check('ميزانية مستحيلة بتفشل مش بتعدي', engine.strict[0].pass === false, JSON.stringify(engine.strict[0]));
check('ffmpeg مش داخل في أول فتح', engine.values['ffmpeg-lazy'] < 1024, `${engine.values['ffmpeg-lazy']}KB`);

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('perf');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const rows = [...body.querySelectorAll('#pf-list li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  body.querySelector('#pf-run')?.click();
  await new Promise((r) => setTimeout(r, 700));
  const state = body.querySelector('#pf-state')?.textContent?.trim() || '';
  return { rows, state };
});
check('اللوحة بتعرض كل الميزانيات بقيمها', panel.rows.length >= 6 && panel.rows.some((r) => /KB/.test(r)), `${panel.rows.length} صف · ${panel.rows[0]?.slice(0, 80)}`);
check('والزرار بيعيد القياس ويقول النتيجة', /جوّه الحد|فوق الحد/.test(panel.state), panel.state);

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'أداء';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«أداء» في البحث بيلاقي اللوحة', search.some((l) => /ميزانيات الأداء/.test(l)), search.join(' | '));

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');
console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
