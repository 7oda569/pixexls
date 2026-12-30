// Reference collections (req. 248): a file that is not really an image must be refused OUT LOUD, in the
// collection it was picked for, before anything is pressed. The face-swap panel already did this; this
// panel only said it in the top line, which is off-screen once you are down in a collection.
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

writeFileSync('/tmp/fake248.png', Buffer.from('<!doctype html><html><body><script>alert(1)</script></body></html>'));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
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

// Open from the UI and create a collection the way a person would.
await page.evaluate(() => window.__pixexls.shell.ui.openSheet('referenceSets'));
await page.waitForSelector('#rc-name', { timeout: 15000 });
await page.type('#rc-name', 'مجموعة الاختبار');
await page.click('#rc-create');
await page.waitForFunction(() => document.querySelectorAll('[data-rc-col]').length > 0, { timeout: 10000 });
const colId = await page.evaluate(() => document.querySelector('[data-rc-col]').dataset.rcCol);
check('مجموعة اتعملت من الواجهة', !!colId, colId);

// Pick the fake file through the input the label opens. Nothing is pressed after this.
const input = await page.$(`#rc-file-${colId}`);
await input.uploadFile('/tmp/fake248.png');
await page.waitForFunction(
  (id) => {
    const el = document.querySelector(`[data-rc-err="${id}"]`);
    return el && !el.hidden && (el.textContent || '').trim().length > 0;
  },
  { timeout: 8000 }, colId
).catch(() => {});

const afterFake = await page.evaluate((id) => {
  const err = document.querySelector(`[data-rc-err="${id}"]`);
  const pick = document.querySelector(`[data-rc-pick="${id}"]`);
  const rect = err ? err.getBoundingClientRect() : null;
  return {
    text: err ? err.textContent.trim() : '',
    visible: !!err && !err.hidden && !!rect && rect.width > 0 && rect.height > 0,
    inViewport: !!rect && rect.top >= 0 && rect.bottom <= window.innerHeight + 1,
    label: pick ? pick.textContent.trim() : '',
    items: document.querySelectorAll('[data-rc-item]').length,
    state: (document.querySelector('#rc-state') || {}).textContent || ''
  };
}, colId);

check('الرسالة ظاهرة جوه المجموعة قبل أي ضغط', afterFake.visible, afterFake.text.slice(0, 90));
check('ونصها نفس رسالة تبديل الوش (سبب من المحتوى)', /مش عارف نوع الملف|not be read from its contents/.test(afterFake.text) && /fake248\.png/.test(afterFake.text), afterFake.text.slice(0, 90));
check('وفي مكان الحالة فوق كمان', /fake248\.png/.test(afterFake.state), afterFake.state.slice(0, 60));
check('والزرار مش بيقول «أضف مرجع» وهو غلط', /مرفوض/.test(afterFake.label), afterFake.label);
check('ومفيش مرجع اتضاف', afterFake.items === 0, String(afterFake.items));

// A real image still goes in, and the picker goes back to normal.
const input2 = await page.$(`#rc-file-${colId}`);
await input2.uploadFile('/workspace/pixexls/tests/fixture.png');
await page.waitForFunction(() => document.querySelectorAll('[data-rc-item]').length > 0, { timeout: 10000 }).catch(() => {});
const afterReal = await page.evaluate((id) => ({
  items: document.querySelectorAll('[data-rc-item]').length,
  label: (document.querySelector(`[data-rc-pick="${id}"]`) || {}).textContent || '',
  errHidden: (() => { const e = document.querySelector(`[data-rc-err="${id}"]`); return !e || e.hidden; })()
}), colId);
check('صورة حقيقية بتتقبل والزرار رجع طبيعي', afterReal.items === 1 && /أضف مرجع/.test(afterReal.label) && afterReal.errHidden, `items=${afterReal.items}`);

// The refusal is text, so it has to be readable on every theme and both widths — the weakest item on screen.
const contrast = await page.evaluate(async () => {
  const { setTheme, THEMES } = await import(new URL('js/engines/theme.js', location.href).href);
  const lum = (c) => {
    const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const parse = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const bgOf = (el) => {
    let n = el;
    while (n && n !== document.documentElement) {
      const c = getComputedStyle(n).backgroundColor;
      const p = parse(c);
      if (p.length === 3 && !/rgba\(0, 0, 0, 0\)/.test(c)) return p;
      n = n.parentElement;
    }
    return parse(getComputedStyle(document.body).backgroundColor);
  };
  const out = [];
  for (const t of THEMES) {
    setTheme(t.id);
    await new Promise((r) => setTimeout(r, 60));
    const el = document.querySelector('[data-rc-err]');
    if (!el) { out.push({ theme: t.id, ratio: 0 }); continue; }
    el.hidden = false;
    const fg = parse(getComputedStyle(el).color);
    const bg = bgOf(el);
    const a = lum(fg), b = lum(bg);
    out.push({ theme: t.id, ratio: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100 });
  }
  return out;
});
const worst = contrast.reduce((m, x) => (x.ratio < m.ratio ? x : m), contrast[0] || { ratio: 0 });
check('رسالة الرفض مقروءة على الأربع ثيمات', contrast.length === 4 && worst.ratio >= 4.5, contrast.map((c) => `${c.theme} ${c.ratio}`).join(' · '));

// Same measurement on a phone width: the rule is every theme on 1280 AND 390, light measured first.
await page.setViewport({ width: 390, height: 844 });
await wait(250);
const phone = await page.evaluate(async () => {
  const { setTheme, THEMES } = await import(new URL('js/engines/theme.js', location.href).href);
  const lum = (c) => {
    const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const parse = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const bgOf = (el) => {
    let n = el;
    while (n && n !== document.documentElement) {
      const c = getComputedStyle(n).backgroundColor;
      const p = parse(c);
      if (p.length === 3 && !/rgba\(0, 0, 0, 0\)/.test(c)) return p;
      n = n.parentElement;
    }
    return parse(getComputedStyle(document.body).backgroundColor);
  };
  const out = [];
  for (const t of THEMES) {
    setTheme(t.id);
    await new Promise((r) => setTimeout(r, 60));
    const el = document.querySelector('[data-rc-err]');
    if (!el) { out.push({ theme: t.id, ratio: 0 }); continue; }
    el.hidden = false;
    const a = lum(parse(getComputedStyle(el).color));
    const b = lum(bgOf(el));
    out.push({ theme: t.id, ratio: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100 });
  }
  return { out, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
});
const worstPhone = phone.out.reduce((m, x) => (x.ratio < m.ratio ? x : m), phone.out[0] || { ratio: 0 });
check('نفس الرسالة مقروءة على الأربع ثيمات على 390', phone.out.length === 4 && worstPhone.ratio >= 4.5, phone.out.map((c) => `${c.theme} ${c.ratio}`).join(' · '));
check('و390 مفيهوش تجاوز عرض', phone.overflow <= 0, String(phone.overflow));

const clipped = await page.evaluate(() => [...document.querySelectorAll('#sheet button, #sheet label.chip')].filter((b) => (b.textContent || '').trim() && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()));
check('مفيش نص زرار مقطوع', clipped.length === 0, clipped.join(' · '));
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));

await browser.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
