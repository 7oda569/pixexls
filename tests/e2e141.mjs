// UI polish E2E: the design rules that are cheap to check and expensive to lose — fixed-width digits
// on numbers that change, real touch targets on a phone, no `transition: all`, and a toolbar that
// still fits after the bigger hit areas.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile141-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(800);

const digits = await page.evaluate(() => {
  const z = document.querySelector('#btn-zoom-fit');
  return { value: z ? getComputedStyle(z).fontVariantNumeric : 'missing', text: z ? z.textContent.trim() : '' };
});
check('أرقام الزوم بعرض ثابت (tabular-nums)', digits.value.includes('tabular-nums'), `${digits.value} · ${digits.text}`);

const transitions = await page.evaluate(() => {
  const bad = [];
  for (const sheet of document.styleSheets) {
    let rules = [];
    try { rules = [...sheet.cssRules]; } catch (e) { continue; }
    const walk = (list) => {
      for (const r of list) {
        if (r.cssRules) walk([...r.cssRules]);
        const t = r.style && (r.style.transition || r.style.getPropertyValue('transition'));
        if (t && /(^|,)\s*all\b/.test(t)) bad.push(`${r.selectorText}: ${t}`);
        const tp = r.style && r.style.getPropertyValue('transition-property');
        if (tp && /\ball\b/.test(tp)) bad.push(`${r.selectorText}: property all`);
      }
    };
    walk(rules);
  }
  return bad;
});
check('مفيش transition: all في أي ورقة ستايل', transitions.length === 0, transitions.slice(0, 2).join(' | '));

// Open a sheet on a phone and measure the real hit areas.
const sizes = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('settingsIO');
  await new Promise((r) => setTimeout(r, 900));
  const box = (sel) => [...document.querySelectorAll(sel)].map((e) => Math.round(e.getBoundingClientRect().height)).filter((h) => h > 0);
  return { buttons: box('.sheet .btn'), chips: box('.sheet .chip') };
});
const minBtn = sizes.buttons.length ? Math.min(...sizes.buttons) : 0;
const minChip = sizes.chips.length ? Math.min(...sizes.chips) : 0;
check('أزرار اللوحة ≥ ٤٠px على الموبايل', minBtn >= 40, `${minBtn}px من ${sizes.buttons.length} زرار`);
check('وشرائح الحالة ≥ ٤٠px', minChip >= 40 || sizes.chips.length === 0, `${minChip}px من ${sizes.chips.length} شريحة`);

const layout = await page.evaluate(() => ({
  scrollW: document.scrollingElement.scrollWidth,
  innerW: window.innerWidth,
  headerH: Math.round((document.querySelector('#topbar') || document.querySelector('header') || document.body).getBoundingClientRect().height)
}));
check('مفيش تجاوز أفقي بعد تكبير مساحات اللمس', layout.scrollW <= layout.innerW + 1, `${layout.scrollW} ≤ ${layout.innerW}`);

const wrap = await page.evaluate(() => {
  const h = document.querySelector('.sheet h3');
  return h ? getComputedStyle(h).textWrap || getComputedStyle(h).textWrapStyle || 'none' : 'missing';
});
check('عناوين اللوحات بتتكسر بتوازن', ['balance', 'pretty'].includes(String(wrap).trim()), String(wrap));

const reduced = await page.evaluate(() => {
  const s = [...document.styleSheets].some((sheet) => {
    try { return [...sheet.cssRules].some((r) => /prefers-reduced-motion/.test(r.cssText)); } catch (e) { return false; }
  });
  return s;
});
check('في احترام لـprefers-reduced-motion', reduced === true, '');

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await page.screenshot({ path: 'tests/shots/1410-mobile-sheet.png' });
await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e141.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
