// First-run card vs panels (found by eye on a 1280 screenshot): the welcome card is a full-screen
// takeover at z 8950, so every panel opened while it is up rendered underneath it and its text was
// dimmed. Opening a panel must now drop the card, and the panel must be the thing on top.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

for (const w of [1280, 390]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: w === 390 ? 844 : 900 });
  await page.setBypassServiceWorker().catch(() => {});
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
  await page.evaluate(() => localStorage.removeItem('pixexls.onboarded'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#first-run', { timeout: 15000 });
  check(`${w}: كارت أول مرة بيظهر`, true);

  // Open the panel the way a user does: the Help menu on desktop, the ☰ menu on 390. Every click is a
  // real mouse click at the element's own coordinates.
  const coords = async (re, scope = 'body') => page.evaluate((reSrc, scopeSel) => {
    const rx = new RegExp(reSrc);
    const root = document.querySelector(scopeSel) || document.body;
    const all = [...root.querySelectorAll('button, [role="menuitem"], [data-sheet]')];
    if (root.matches('button, [role="menuitem"], [data-sheet]')) all.unshift(root);
    const el = all.find((b) => b.offsetParent !== null && (rx.test((b.textContent || '').trim()) || b.id === scopeSel.slice(1)));
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  }, re.source, scope);
  const mouseClick = async (re, scope) => {
    const c = await coords(re, scope);
    if (!c) return false;
    await page.mouse.click(c.x, c.y);
    await wait(900);
    return true;
  };

  let route = 'help';
  let opened = await mouseClick(/^(مساعدة|Help)$/);
  if (opened) opened = await mouseClick(/عقود الواجهات|API contracts/);
  if (!opened) {
    route = 'menu';
    opened = await mouseClick(/^\s*$/, '#btn-menu'); // the ☰ button carries no text
    opened = await mouseClick(/عقود الواجهات|API contracts/, '#sheet');
  }
  const sheetOpen = await page.evaluate(() => document.getElementById('sheet')?.hidden === false);
  check(`${w}: اللوحة فتحت من ${route === 'help' ? 'قائمة مساعدة' : 'قائمة ☰'}`, sheetOpen === true);

  const card = await page.$('#first-run');
  check(`${w}: كارت أول مرة اتشال لما اللوحة فتحت`, card === null);

  // The panel must be the thing on top at its own centre, not something else over it.
  const top = await page.evaluate(() => {
    const sheet = document.getElementById('sheet');
    const r = sheet.getBoundingClientRect();
    const el = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2));
    return { inSheet: sheet.contains(el), tag: el?.tagName, id: el?.id || '', top: Math.round(r.top) };
  });
  check(`${w}: مفيش حاجة فوق اللوحة`, top.inSheet === true, `${top.tag}#${top.id}`);

  // The panel's own button, pressed with the mouse at its real coordinates.
  const btn = await page.evaluate(() => {
    const b = [...document.querySelectorAll('#sheet button')].find((x) => /تحقّق من كل العقود/.test(x.textContent || ''));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  });
  check(`${w}: زرار التحقق موجود`, !!btn);
  if (btn) {
    await page.mouse.click(btn.x, btn.y);
    // The check imports 11 modules, so wait for the result instead of assuming a fixed delay — a fixed
    // 1.5s passed locally and failed on the published site.
    await page.waitForFunction(() => /مطابقة|مش مطابق/.test(document.querySelector('#sheet')?.innerText || ''), { timeout: 20000 }).catch(() => {});
    const res = await page.evaluate(() => (document.querySelector('#sheet')?.innerText || ''));
    check(`${w}: التحقق بيرجع نتيجة مطابقة`, /مطابقة/.test(res), (res.match(/كل العقود[^\n]*/) || [''])[0].slice(0, 90));
  }
  // Every theme, light first: the panel's words must clear 4.5:1 and its glyphs 3:1 on all four. The
  // green badge that passed on dark measured 1.65:1 on light and 1.56:1 on paper before this check.
  for (const theme of ['light', 'sepia', 'dark', 'midnight']) {
    const m = await page.evaluate(async (base, id) => {
      const mod = await import(base + '/js/engines/theme.js');
      mod.applyTheme(id);
      await new Promise((r) => setTimeout(r, 250));
      const sheet = document.getElementById('sheet');
      const m = mod.measureSurface({ root: sheet });
      return { min: m.min, below: m.below.map((b) => `${b.label} ${b.ratio}`), imin: m.icons.min, ibelow: m.icons.below.length };
    }, BASE, theme);
    check(`${w} · ${theme}: أقل تباين نص في اللوحة ≥ 4.5`, m.min !== null && m.min >= 4.5, `${m.min && m.min.toFixed(2)}${m.below.length ? ' · ' + m.below.join(', ') : ''}`);
    check(`${w} · ${theme}: أقل تباين أيقونة ≥ 3`, m.imin === null || m.imin >= 3, `${m.imin && m.imin.toFixed(2)}`);
  }
  check(`${w}: مفيش أخطاء صفحة`, errs.length === 0, errs.join(' | ').slice(0, 120));
  await page.close();
}
await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
