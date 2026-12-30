// Every field colour is checked on EVERY theme and BOTH widths (rule added after a fix that passed on
// the dark theme and left light unreadable at 1.13:1). Placeholder ≥ 4.5, typed text ≥ 4.5, border
// ≥ 3 against the field fill and against the panel around it.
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

const THEMES = ['light', 'dark', 'midnight', 'sepia'];
const WIDTHS = [1280, 390];

const measure = async (theme, width) => page.evaluate(async (themeId, w) => {
  const { setTheme } = await import(new URL('js/engines/theme.js', location.href).href);
  setTheme(themeId);
  await new Promise((r) => setTimeout(r, 250));
  const lum = (rgb) => {
    const m = String(rgb).match(/[\d.]+/g);
    if (!m) return null;
    const c = m.slice(0, 3).map((v) => Number(v) / 255);
    const f = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratio = (a, b) => { const la = lum(a), lb = lum(b); if (la == null || lb == null) return null; const hi = Math.max(la, lb), lo = Math.min(la, lb); return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100; };
  const opaque = (c) => c && !/rgba\(0, 0, 0, 0\)/.test(c) && !/transparent/.test(c);
  const surfaceOf = (el) => {
    let n = el;
    while (n && n !== document.documentElement) {
      const bg = getComputedStyle(n).backgroundColor;
      if (opaque(bg)) return bg;
      n = n.parentElement;
    }
    return getComputedStyle(document.body).backgroundColor;
  };
  const probe = (el, name) => {
    if (!el) return { name, missing: true };
    // Write a real value first: the light-theme bug had placeholder 7.06 and typed text 1.13, so a
    // test that only reads the placeholder colour passes while the field is unreadable.
    if ('value' in el) { try { el.value = el.type === 'number' ? '120' : 'نص مكتوب 123'; } catch { /* readonly */ } }
    const cs = getComputedStyle(el);
    const panel = surfaceOf(el.parentElement || el);
    const fill = opaque(cs.backgroundColor) ? cs.backgroundColor : panel;
    return {
      name,
      fill,
      panel,
      typed: ratio(cs.color, fill),
      typedLen: ('value' in el ? String(el.value || '').length : 1),
      placeholder: ratio(getComputedStyle(el, '::placeholder').color, fill),
      borderFill: ratio(cs.borderTopColor, fill),
      borderPanel: ratio(cs.borderTopColor, panel)
    };
  };
  const out = [];
  // Each panel's own field, measured while that panel is open.
  window.__pixexls.shell.ui.closeSheet?.();
  window.__pixexls.shell.ui.openSheet('assetSearch');
  await new Promise((r) => setTimeout(r, 700));
  out.push(probe(document.getElementById('as-q'), 'as-q'));
  window.__pixexls.shell.ui.openSheet('decisions');
  await new Promise((r) => setTimeout(r, 700));
  out.push(probe(document.querySelector('[data-dc-note]'), 'dc-note'));
  window.__pixexls.shell.ui.openSheet('responsive');
  await new Promise((r) => setTimeout(r, 700));
  out.push(probe(document.getElementById('rs-width'), 'rs-width'));
  window.__pixexls.shell.ui.closeSheet?.();
  await new Promise((r) => setTimeout(r, 300));
  out.push(probe(document.getElementById('ai-input'), 'ai-input'));
  out.push(probe(document.getElementById('doc-name'), 'doc-name'));
  const dock = document.getElementById('dock-layer-search');
  if (dock) out.push(probe(dock, 'dock-layer-search'));
  return { theme: document.documentElement.dataset.theme, width: w, fields: out.filter((f) => !f.missing) };
}, theme, width);

let allOk = true;
const report = [];
for (const theme of THEMES) {
  for (const w of WIDTHS) {
    await page.setViewport({ width: w, height: w < 600 ? 844 : 900 });
    await wait(250);
    const m = await measure(theme, w);
    const bad = m.fields.filter((f) => f.missing || !(f.typed >= 4.5 && f.placeholder >= 4.5 && f.borderFill >= 3 && f.borderPanel >= 3));
    if (bad.length) allOk = false;
    report.push({ theme: m.theme, w, fields: m.fields, bad: bad.map((f) => ({ name: f.name, typed: f.typed, ph: f.placeholder, bFill: f.borderFill, bPanel: f.borderPanel, missing: f.missing })) });
    console.log(`  ${m.theme} @${w}: ` + m.fields.map((f) => `${f.name}[نص ${f.typed} · ph ${f.placeholder} · حد ${f.borderFill}/${f.borderPanel}]`).join('  '));
  }
}
check('كل الحقول فوق الحدود على الثيمات الأربعة وفي العرضين', allOk, allOk ? '٤ ثيمات × عرضين' : JSON.stringify(report.filter((r) => r.bad.length)));

const typedNumbers = report.map((r) => `${r.theme}@${r.w}: ` + (r.fields || []).map((f) => `${f.name} ${f.typed}`).join(' · '));
const noLen = report.flatMap((r) => (r.fields || []).filter((f) => !(f.typedLen > 0)).map((f) => `${r.theme}@${r.w}:${f.name}=${f.typedLen}`));
check('النص المكتوب نفسه مقاس في كل حقل (مش الـplaceholder بس)', report.every((r) => (r.fields || []).length > 0) && noLen.length === 0, noLen.length ? noLen.join(', ') : typedNumbers.slice(0, 1).join(''));

const lightFirst = report.find((r) => r.theme === 'light');
check('الثيم الفاتح مقاس الأول ومعدّي', !!lightFirst && lightFirst.bad.length === 0, JSON.stringify(lightFirst?.bad || []));

const typedOnLight = await page.evaluate(async () => {
  const { setTheme } = await import(new URL('js/engines/theme.js', location.href).href);
  setTheme('light');
  await new Promise((r) => setTimeout(r, 300));
  window.__pixexls.shell.ui.openSheet('assetSearch');
  await new Promise((r) => setTimeout(r, 700));
  const el = document.getElementById('as-q');
  el.value = 'نص مكتوب';
  const cs = getComputedStyle(el);
  const lum = (rgb) => { const m = String(rgb).match(/[\d.]+/g).slice(0, 3).map((v) => Number(v) / 255); const f = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
  const a = lum(cs.color), b = lum(cs.backgroundColor);
  const hi = Math.max(a, b), lo = Math.min(a, b);
  return { ratio: Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100, fill: cs.backgroundColor, color: cs.color };
});
check('النص المكتوب على الثيم الفاتح مقروء', typedOnLight.ratio >= 4.5, `${typedOnLight.ratio}:1 (${typedOnLight.color} على ${typedOnLight.fill})`);

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');

console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
