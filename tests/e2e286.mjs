// Localisation system (req. 144): languages are records plus dictionaries, the UI asks the locale for
// direction and formats, and the coverage number is counted from the dictionaries.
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
await page.setViewport({ width: 1280, height: 860 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

const panel = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('language');
  await new Promise((r) => setTimeout(r, 700));
  const body = document.querySelector('.sheet-body');
  // the app's own instance (index.html loads the bundle), not a second copy of the module
  const i18n = window.__pixexls.i18n;
  return {
    rows: [...body.querySelectorAll('#lg-list li')].length,
    coverage: i18n.coverage(),
    text: body.textContent.replace(/\s+/g, ' '),
    buttons: body.querySelectorAll('[data-lang]').length
  };
});
check('لوحة اللغة فيها ٣ لغات', panel.rows === 3 && panel.buttons === 3, String(panel.rows));
check('ونسبة التغطية محسوبة من القواميس', panel.coverage.every((c) => typeof c.percent === 'number' && c.total > 500), JSON.stringify(panel.coverage.map((c) => `${c.id}:${c.percent}%`)));
check('والعربي والإنجليزي ١٠٠٪', panel.coverage.find((c) => c.id === 'ar').percent === 100 && panel.coverage.find((c) => c.id === 'en').percent === 100);
check('وفرنساوي مكتوب عليها نسبة أقل من ١٠٠', panel.coverage.find((c) => c.id === 'fr').percent < 100 && /Français/.test(panel.text));

const french = await page.evaluate(async () => {
  document.querySelector('.sheet-body [data-lang="fr"]').click();
  await new Promise((r) => setTimeout(r, 900));
  const i18n = window.__pixexls.i18n;
  const menus = [...document.querySelectorAll('[data-menu]')].map((b) => b.textContent.trim());
  const body = document.querySelector('.sheet-body');
  return {
    lang: i18n.getLang(),
    dir: document.documentElement.dir,
    htmlLang: document.documentElement.lang,
    menus,
    // a translated key and an untranslated one, to prove the fallback is English and not a raw key
    translated: i18n.t('brush'),
    fallback: i18n.t('cropToArtwork'),
    panelTitle: document.querySelector('#sheet-title')?.textContent?.trim() || '',
    panelVisible: !!body
  };
});
check('التبديل لفرنساوي بيشتغل', french.lang === 'fr' && french.htmlLang === 'fr', `${french.lang}/${french.htmlLang}`);
check('واتجاه الصفحة بقى ltr', french.dir === 'ltr', french.dir);
check('والقوائم بقت فرنساوي', french.menus.slice(0, 4).every((m) => /^(Fichier|Édition|Image|Calque|Sélection|Filtre|Affichage|Extensions|Aide|Menu)/i.test(m)), french.menus.join(' | ').slice(0, 120));
check('والنص المترجم فرنساوي', /Pinceau/i.test(french.translated), french.translated);
check('والنص اللي لسه مش مترجم بيرجع إنجليزي مش مفتاح', french.fallback !== 'cropToArtwork' && /[A-Za-z]/.test(french.fallback), french.fallback);

const back = await page.evaluate(async () => {
  const i18n = window.__pixexls.i18n;
  i18n.setLang('ar');
  await new Promise((r) => setTimeout(r, 700));
  const menus = [...document.querySelectorAll('[data-menu]')].map((b) => b.textContent.trim());
  return { dir: document.documentElement.dir, lang: i18n.getLang(), firstMenu: menus[0] || '' };
});
check('والرجوع للعربي بيرجّع الاتجاه والنصوص', back.dir === 'rtl' && back.lang === 'ar' && /ملف/.test(back.firstMenu), `${back.dir} · ${back.firstMenu}`);

const formats = await page.evaluate(async () => {
  const i18n = window.__pixexls.i18n;
  i18n.setLang('fr');
  const frN = i18n.n(1234.5);
  const frD = i18n.d(new Date(2026, 11, 29));
  i18n.setLang('ar');
  const arN = i18n.n(1234.5);
  const arD = i18n.d(new Date(2026, 11, 29));
  i18n.setLang('ar');
  return { frN, frD, arN, arD };
});
check('الأرقام والتواريخ بتتبع اللغة', formats.frN !== formats.arN && formats.frD !== formats.arD, JSON.stringify(formats));

const search = await page.evaluate(async () => {
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'لغة';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«لغة» بيلاقي لغة الواجهة', search.some((l) => /لغة/.test(l)), search.join(' | '));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
