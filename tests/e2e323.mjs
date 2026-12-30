// Analysis agent (req. 44): the verdict must be built on the design's own numbers, must say where it came
// from, must drop a claim with an invented number, and must still answer when no provider responds.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 950 });
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  } catch {}
});
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await page.evaluate(() => document.getElementById('first-run')?.remove());

// A design with something in it, so there is something to measure.
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.addImageLayer?.('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 400, 300, 'طبقة اختبار');
  // A layer pressed against the edge: the margin issue is a real measured problem, not a seeded one.
  const l = s.doc.layers[s.doc.layers.length - 1];
  if (l) s.updateLayer(l.id, { x: 0, y: 0 });
});

const inMenu = await page.evaluate(async () => {
  const btn = [...document.querySelectorAll('[data-menu]')].find((b) => (b.textContent || '').includes('مساعدة'));
  if (!btn) return false;
  btn.click();
  await new Promise((r) => setTimeout(r, 400));
  const txt = document.querySelector('.menu-pop')?.innerText || '';
  document.body.click();
  return txt.includes('وكيل التحليل');
});
check('الوكيل ليه مدخل في القايمة', inMenu === true);

await page.evaluate(() => window.__pixexls.shell.ui.openSheet('analysisAgent'));
await page.waitForSelector('#aa-run', { timeout: 15000 });
await page.waitForFunction(() => document.querySelectorAll('[data-aa-fact]').length > 0, { timeout: 15000 }).catch(() => {});
const facts = await page.evaluate(() => [...document.querySelectorAll('[data-aa-fact]')].map((f) => f.dataset.aaFact));
check('القياسات بتتقرا بمجرد فتح اللوحة', facts.length >= 3, facts.join(','));

// The rule that makes this a verdict and not an opinion: a number that is not in the brief is dropped.
const validation = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/analysis-agent.js', location.href).href);
  const f = [{ key: 'layers', value: 3 }, { key: 'minContrast', value: 2.1 }];
  const r = m.validateClaims('شغال: فيه 3 طبقات\nمشكلة: التباين 2.1:1 ضعيف\nتحسين: ارفع التباين لـ7:1', f);
  return { kept: r.kept.length, dropped: r.dropped.map((d) => d.why), droppedNums: r.dropped.flatMap((d) => d.numbers || []) };
});
check('رقم من القياسات بيعدي', validation.kept === 2, String(validation.kept));
check('ورقم مخترع بيتشال', validation.dropped.includes('number-not-in-brief') && validation.droppedNums.includes('7'), JSON.stringify(validation.droppedNums));

// No provider: the agent still answers from the local measurement and says so.
const fallback = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/analysis-agent.js', location.href).href);
  const dead = async () => { throw new Error('network-down'); };
  const res = await m.analyseDesign(window.__pixexls.store, { fetchImpl: dead });
  return { ok: res.ok, source: res.source, problems: (res.problems || []).length, fixes: (res.fixes || []).length, works: (res.works || []).length, notes: (res.notes || []).length };
});
// With no provider the agent must still answer. What it answers depends on the design: a measured
// problem, or an explicit "nothing measured is wrong" note — never an empty panel.
check('من غير مزوّد: حكم محلي مش شاشة فاضية', fallback.ok === true && fallback.source === 'local' && fallback.works + fallback.problems + fallback.fixes + fallback.notes > 0, `${fallback.works}/${fallback.problems}/${fallback.fixes}/${fallback.notes}`);

// The real thing, from the panel, on the published build.
await page.click('#aa-run');
await page.waitForFunction(() => (document.querySelector('#aa-state')?.dataset.source || '') !== '', { timeout: 60000 }).catch(() => {});
const live = await page.evaluate(() => ({
  source: document.querySelector('#aa-state')?.dataset.source || '',
  state: document.querySelector('#aa-state')?.textContent || '',
  works: document.querySelectorAll('[data-aa-item="works"]').length,
  problems: document.querySelectorAll('[data-aa-item="problem"]').length,
  fixes: document.querySelectorAll('[data-aa-item="fix"]').length,
  dropped: document.querySelectorAll('[data-aa-dropped]').length,
  notes: document.querySelectorAll('[data-aa-item="note"]').length
}));
check('الحكم ظهر ومعاه مصدره', live.source === 'model' || live.source === 'local', live.source);
check('وفيه حكم بالأرقام (مشكلة/حل أو ملاحظة مقاسة)', live.problems + live.fixes + live.notes >= 1, `${live.works}/${live.problems}/${live.fixes}/${live.notes}`);
check('ومكتوب مين قاله', /الحكم من/.test(live.state), live.state.slice(0, 110));

const clipped = await page.evaluate(() => [...document.querySelectorAll('#sheet button')].filter((b) => (b.textContent || '').trim() && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()));
check('مفيش نص زرار مقطوع', clipped.length === 0, clipped.join(' · '));
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));

await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
