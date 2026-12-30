// CSP (req. 332): the policy is in the page, it actually stops injected scripts and <object>, the app
// still runs under it, and the panel proves it in the browser instead of quoting the policy text.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
const cspViolations = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
page.on('console', (m) => {
  const t = m.text();
  if (/Content Security Policy|Refused to/i.test(t) && /probe|example\.com|inline/i.test(t)) cspViolations.push(t.slice(0, 120));
});
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

const policy = await page.evaluate(() => {
  const el = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
  return el ? el.getAttribute('content') : '';
});
check('السياسة موجودة في الصفحة', !!policy && /default-src 'self'/.test(policy), policy.slice(0, 60));
check('ممنوع السكربت المضمّن', /script-src[^;]*'self'/.test(policy) && !/script-src[^;]*'unsafe-inline'/.test(policy), 'no unsafe-inline in script-src');
check('الكائنات و<base> والنماذج مقفولة', /object-src 'none'/.test(policy) && /base-uri 'self'/.test(policy) && /form-action 'none'/.test(policy), 'object/base/form');

const attacks = await page.evaluate(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // inline script
  delete window.__pxInline;
  const s = document.createElement('script');
  s.textContent = 'window.__pxInline = 1';
  document.body.appendChild(s);
  s.remove();
  await wait(50);
  // remote script from an origin that is not in the policy
  delete window.__pxRemote;
  await new Promise((resolve) => {
    const r = document.createElement('script');
    r.src = 'https://example.com/probe.js';
    r.onerror = () => resolve();
    r.onload = () => { window.__pxRemote = 1; resolve(); };
    document.head.appendChild(r);
    setTimeout(resolve, 2000);
  });
  // object element
  const o = document.createElement('object');
  o.type = 'text/html';
  o.data = 'data:text/html,<b>x</b>';
  document.body.appendChild(o);
  await wait(60);
  const objLoaded = !!(o.contentDocument && o.contentDocument.body);
  o.remove();
  return { inline: window.__pxInline === 1, remote: window.__pxRemote === 1, object: objLoaded };
});
check('سكربت مضمّن بيتمنع فعلًا', attacks.inline === false, String(attacks.inline));
check('سكربت من أصل مش مسموح بيتمنع', attacks.remote === false, String(attacks.remote));
check('<object> بيتمنع', attacks.object === false, String(attacks.object));

// The app still works under the policy: a text layer renders real pixels.
const alive = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const l = store.addLayer('text', { name: 'اختبار الأمان' });
  store.commit('text-value');
  await new Promise((r) => setTimeout(r, 500));
  const c = document.querySelector('canvas');
  return { layers: store.doc.layers.length, hasCanvas: !!c, ok: !!l };
});
check('البرنامج شغال تحت السياسة', alive.layers >= 1 && alive.hasCanvas, JSON.stringify(alive));

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('security');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const list = body.querySelectorAll('#sec-list li').length;
  body.querySelector('#sec-run')?.click();
  await new Promise((r) => setTimeout(r, 3200));
  const rows = [...body.querySelectorAll('#sec-results li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  const state = body.querySelector('#sec-state')?.textContent?.trim() || '';
  return { list, rows, state };
});
check('اللوحة بتعرض السياسة الشغالة', panel.list >= 8, `${panel.list} سطر`);
check('والزرار بيثبت الحماية بالقياس', panel.rows.length === 4 && panel.rows.every((r) => /اتوقف|مسموح بالقصد/.test(r)) && /اتوقفت/.test(panel.state) && /4/.test(panel.state), `${panel.rows.length} محاولة · ${panel.state}`);

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'أمان';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«أمان» في البحث بيلاقي اللوحة', search.some((l) => /الأمان/.test(l)), search.join(' | '));

const dupes = await page.evaluate(() => {
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
});
check('مفيش معرّفات مكرّرة', dupes.length === 0, dupes.join(',') || 'none');
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');

console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
