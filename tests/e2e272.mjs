// Orchestrator (req. 81): a goal becomes a plan of real steps, the run reports each step, the first
// failure stops it, and a design change goes to the review gate instead of being applied.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await page.setViewport({ width: 390, height: 844, isMobile: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(600);

const opened = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('orchestrator');
  await new Promise((r) => setTimeout(r, 500));
  const body = document.querySelector('.sheet-body');
  return {
    title: document.querySelector('#sheet-title')?.textContent?.trim() || '',
    goals: body.querySelectorAll('[data-goal]').length,
    steps: [...body.querySelectorAll('[data-step]')].map((li) => li.dataset.step),
    run: !!body.querySelector('#orc-run')
  };
});
check('لوحة المنسّق بتفتح بخطة', opened.goals >= 3 && opened.steps.length >= 3 && opened.run, JSON.stringify(opened));

const switched = await page.evaluate(async () => {
  document.querySelector('[data-goal="fix"]').click();
  await new Promise((r) => setTimeout(r, 300));
  return [...document.querySelectorAll('[data-step]')].map((li) => li.dataset.step);
});
check('تغيير الهدف بيغيّر الخطة', switched.length === 2 && switched[0] === 'analyse', switched.join(','));

const ran = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  // A layer pinned to the corner gives the analyst something real to propose a fix for.
  const cv = document.createElement('canvas'); cv.width = 200; cv.height = 200;
  const g = cv.getContext('2d'); g.fillStyle = '#e0b050'; g.fillRect(0, 0, 200, 200);
  store.addImageLayer(cv.toDataURL('image/png'), 200, 200, 'corner-box');
  const last = store.doc.layers[store.doc.layers.length - 1];
  store.updateLayer(last.id, { x: 0, y: 0 }, { commit: false });
  store.commit('case');
  await new Promise((r) => setTimeout(r, 300));
  const before = store.doc.layers.map((l) => ({ id: l.id, x: Math.round(l.x) }));
  document.querySelector('#orc-run').click();
  await new Promise((r) => setTimeout(r, 6000));
  const states = [...document.querySelectorAll('[data-state]')].map((s) => s.dataset.state + ':' + s.textContent.trim());
  return {
    states,
    out: document.querySelector('#orc-out')?.textContent?.trim() || '',
    state: document.querySelector('#orc-state')?.textContent?.trim() || '',
    staged: !!store.edits?.staged,
    unchanged: JSON.stringify(before) === JSON.stringify(store.doc.layers.map((l) => ({ id: l.id, x: Math.round(l.x) })))
  };
});
check('كل خطوة قالت نتيجتها', ran.states.length >= 2 && ran.states.every((s) => !s.endsWith('waiting')), ran.states.join(' | '));
check('التحليل خلص برقم مش بكلام', /اتحلل|analysed/i.test(ran.out), ran.out.replace(/\s+/g, ' ').slice(0, 90));
check('الاقتراح راح بوابة المراجعة مش التصميم', ran.staged === true && ran.unchanged === true, JSON.stringify({ staged: ran.staged, same: ran.unchanged }));
check('واللوحة قالت إن فيه اقتراح مستني', /بوابة المراجعة|review gate/.test(ran.state), ran.state.slice(0, 80));

const failed = await page.evaluate(async () => {
  // The image step with the generator cooling down must stop the run and say why, not report done.
  const mod = await import(new URL('js/engines/ai-engine.js', location.href).href);
  const realFetch = window.fetch;
  window.fetch = async (u, o) => {
    if (String(u).includes('image.pollinations.ai')) return new Response('no', { status: 402 });
    return realFetch(u, o);
  };
  document.querySelector('[data-goal="visual"]').click();
  await new Promise((r) => setTimeout(r, 300));
  document.querySelector('#orc-run').click();
  await new Promise((r) => setTimeout(r, 9000));
  window.fetch = realFetch;
  return {
    states: [...document.querySelectorAll('[data-state]')].map((s) => s.dataset.state + ':' + s.textContent.trim()),
    state: document.querySelector('#orc-state')?.textContent?.trim() || '',
    out: document.querySelector('#orc-out')?.textContent?.trim() || ''
  };
});
check('الفشل بيوقف الخطة', failed.state.includes('وقفت') || /stopped/i.test(failed.state), failed.state.slice(0, 90));
check('والخطوة اللي فشلت بتقول السبب', /rateLimited|فشل|failed/i.test(failed.out), failed.out.replace(/\s+/g, ' ').slice(0, 120));
check('مفيش خطوة اتقال عليها «تم» بعد الفشل', !failed.states.some((s) => s.endsWith('تم') && s.startsWith('image')), failed.states.join(' | '));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await page.evaluate(async () => {
  document.querySelector('[data-goal="fix"]').click();
  await new Promise((r) => setTimeout(r, 300));
});
await wait(400);
await page.screenshot({ path: '/tmp/e2e272-orchestrator.png' });
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
