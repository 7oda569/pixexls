// Product page (req. 388): a real page, not a spec. It must load, show its screenshots, say what is
// NOT in the product, and be readable on a phone — with contrast measured, not assumed.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.goto(BASE + '/site/', { waitUntil: 'load' });
await wait(600);

const pageInfo = await page.evaluate(() => ({
  title: document.title,
  h1: document.querySelector('h1')?.textContent || '',
  cta: document.querySelector('a.cta')?.getAttribute('href') || '',
  images: [...document.images].map((i) => ({ src: i.getAttribute('src'), w: i.naturalWidth })),
  notSection: document.querySelector('#not')?.textContent || '',
  limitsLink: !!document.querySelector('a[href$="LIMITS.md"]')
}));
check('الصفحة بتحمّل بعنوانها', /Pixexls/.test(pageInfo.title) && pageInfo.h1.length > 10, pageInfo.title);
check('زرار «افتح البرنامج» بيوّدي للبرنامج', pageInfo.cta === '../', pageInfo.cta);
check('اللقطات كلها اتحمّلت فعلًا', pageInfo.images.length >= 3 && pageInfo.images.every((i) => i.w > 100), pageInfo.images.map((i) => `${i.src}:${i.w}`).join(' · '));
check('فيها قسم صريح «إيه اللي مش موجود»', /مش موجود/.test(pageInfo.notSection) && /مفيش حسابات/.test(pageInfo.notSection), pageInfo.notSection.slice(0, 60).replace(/\s+/g, ' '));
check('وفيها لينك للحدود الكاملة', pageInfo.limitsLink);

// Contrast of every text node on the page: the smallest number is what counts, not a table average.
const contrast = await page.evaluate(() => {
  const lum = (c) => {
    const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const parse = (s) => { const m = String(s).match(/\d+(\.\d+)?/g); return m ? m.slice(0, 3).map(Number) : null; };
  const bgOf = (el) => { let n = el; while (n && n !== document.documentElement) { const c = getComputedStyle(n).backgroundColor; const p = parse(c); if (p && !/rgba\(0, 0, 0, 0\)/.test(c)) return p; n = n.parentElement; } return [16, 14, 13]; };
  let min = 99; let worst = '';
  for (const el of document.querySelectorAll('body *')) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    const fg = parse(cs.color); if (!fg) continue;
    const bg = bgOf(el);
    const L1 = lum(fg); const L2 = lum(bg);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    if (ratio < min) { min = ratio; worst = (el.textContent || '').trim().slice(0, 30); }
  }
  return { min: Math.round(min * 100) / 100, worst };
});
check('أقل تباين نص في الصفحة ≥ 4.5', contrast.min >= 4.5, `${contrast.min}:1 — «${contrast.worst}»`);

// Phone: no sideways scrolling, and the CTA is still on screen.
const phone = await browser.newPage();
await phone.setViewport({ width: 390, height: 844 });
await phone.setBypassServiceWorker().catch(() => {});
await phone.goto(BASE + '/site/', { waitUntil: 'load' });
// The screenshots are lazy: scroll them into view before judging whether they loaded, otherwise the
// check measures "not fetched yet" and calls it broken.
await phone.evaluate(async () => { window.scrollTo(0, document.body.scrollHeight); await new Promise((r) => setTimeout(r, 700)); window.scrollTo(0, 0); });
await wait(400);
const mobile = await phone.evaluate(() => ({
  overflow: document.documentElement.scrollWidth - window.innerWidth,
  cta: (() => { const el = document.querySelector('a.cta'); const r = el.getBoundingClientRect(); return r.width > 80 && r.top < window.innerHeight; })(),
  brokenImages: [...document.images].filter((i) => !i.naturalWidth).length
}));
check('على 390 مفيش سكرول أفقي', mobile.overflow <= 1, `${mobile.overflow}px`);
check('والزرار ظاهر على الموبايل', mobile.cta === true);
check('ومفيش صورة مكسورة على الموبايل', mobile.brokenImages === 0);
await phone.close();

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));
await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
