// Prompt builder and plugins are one click away (review, 29 Dec): the rail carries them as actions, the
// rail does not scroll at 390px, and the canvas does not shrink because of them.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const errs = [];

for (const vp of [{ w: 390, h: 844, name: 'موبايل' }, { w: 1280, h: 900, name: 'ديسكتوب' }]) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 100)));
  await page.setBypassServiceWorker(true).catch(() => {});
  await page.setViewport({ width: vp.w, height: vp.h });
  await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
  await page.evaluate(() => document.querySelector('#fr-skip')?.click());
  await wait(700);

  const rail = await page.evaluate(() => {
    const el = document.getElementById('toolbar');
    const stage = document.getElementById('stage').getBoundingClientRect();
    return {
      actions: el.querySelectorAll('[data-sheet]').length,
      prompt: !!el.querySelector('[data-sheet="prompt"]'),
      plugins: !!el.querySelector('[data-sheet="plugins"]'),
      scroll: el.scrollHeight - el.clientHeight,
      stageW: Math.round(stage.width),
      labels: [...el.querySelectorAll('[data-sheet]')].map((b) => b.getAttribute('aria-label'))
    };
  });
  check(`${vp.name}: زرارين في الشريط بأسماء مقروءة`, rail.actions === 2 && rail.prompt && rail.plugins && rail.labels.every((l) => l && l.length > 2), JSON.stringify(rail.labels));
  check(`${vp.name}: الشريط مش بيسكرول`, rail.scroll <= 0, `scroll ${rail.scroll}`);
  check(`${vp.name}: الكانفس ما اتضيّقش`, rail.stageW >= (vp.w === 390 ? 340 : 950), `${rail.stageW}px`);

  const opened = await page.evaluate(async () => {
    const railEl = document.getElementById('toolbar');
    const out = {};
    for (const kind of ['prompt', 'plugins']) {
      railEl.querySelector(`[data-sheet="${kind}"]`).click();
      for (let i = 0; i < 40 && document.querySelector('#sheet')?.hidden !== false; i += 1) await new Promise((r) => setTimeout(r, 100));
      await new Promise((r) => setTimeout(r, 400));
      out[kind] = { open: !document.querySelector('#sheet')?.hidden, title: document.querySelector('#sheet-title')?.textContent?.trim() || '', body: (document.querySelector('#sheet-body')?.textContent || '').trim().length };
      window.__pixexls.shell.ui.closeSheet?.();
      await new Promise((r) => setTimeout(r, 200));
    }
    return out;
  });
  check(`${vp.name}: «برومبت» بيفتح باني البرومبت`, opened.prompt.open && /برومبت|Prompt/.test(opened.prompt.title) && opened.prompt.body > 50, JSON.stringify(opened.prompt));
  check(`${vp.name}: «إضافات» بيفتح لوحة الإضافات`, opened.plugins.open && opened.plugins.body > 30, JSON.stringify(opened.plugins));

  if (vp.w === 390) await page.screenshot({ path: '/tmp/e2e265-rail.png' });
  await page.close();
}

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
