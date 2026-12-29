// Reviewer round on 0.147.19: the tab strip must not float above a panel, and its ✕ must be tappable.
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
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

const closed = await page.evaluate(async () => {
  // two tabs, so a stray close would be visible
  window.__pixexls.store.addDocTab?.();
  await new Promise((r) => setTimeout(r, 400));
  const count = () => document.querySelectorAll('#doc-tabs .doc-tab').length;
  const before = count();
  await window.__pixexls.shell.ui.openSheet('theme');
  await new Promise((r) => setTimeout(r, 900));
  const x = document.querySelector('#doc-tabs .doc-tab-x');
  const rect = x ? x.getBoundingClientRect() : null;
  const hit = document.elementFromPoint(300, 15);
  const hitId = hit ? `${hit.tagName}.${hit.className}` : 'none';
  const insideTabs = !!(hit && hit.closest && hit.closest('#doc-tabs'));
  // a real tap where the ✕ sits, while the panel is open
  if (x) {
    const opts = { bubbles: true, cancelable: true, clientX: 300, clientY: 15 };
    x.dispatchEvent(new MouseEvent('pointerdown', opts));
    x.dispatchEvent(new MouseEvent('mousedown', opts));
    x.dispatchEvent(new MouseEvent('click', opts));
  }
  await new Promise((r) => setTimeout(r, 400));
  const after = count();
  const pointerEvents = getComputedStyle(document.querySelector('#doc-tabs')).pointerEvents;
  return { before, after, rect: rect ? { w: Math.round(rect.width), h: Math.round(rect.height) } : null, hitId, insideTabs, pointerEvents };
});
check('التبويبات مش فوق اللوحة (الضغط بيروح للـscrim)', closed.insideTabs === false && closed.pointerEvents === 'none', `${closed.hitId} · ${closed.pointerEvents}`);
check('وضغطة على ✕ واللوحة مفتوحة مبتقفلش تبويب', closed.before === closed.after, `${closed.before} → ${closed.after}`);
check('ومساحة ضغط ✕ ≥ ٢٤×٢٤', !!closed.rect && closed.rect.w >= 24 && closed.rect.h >= 24, JSON.stringify(closed.rect));

const free = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  await new Promise((r) => setTimeout(r, 500));
  const strip = document.querySelector('#doc-tabs');
  const before = document.querySelectorAll('#doc-tabs .doc-tab').length;
  const x = document.querySelector('#doc-tabs .doc-tab-x');
  const rect = x.getBoundingClientRect();
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  return { pointerEvents: getComputedStyle(strip).pointerEvents, hitsX: !!(hit && hit.closest && hit.closest('.doc-tab-x')), before };
});
check('ولما اللوحة تتقفل التبويبات بترجع تشتغل', free.pointerEvents !== 'none' && free.hitsX === true, `${free.pointerEvents} · ${free.hitsX}`);

// the small one: the audit stats should not break mid-phrase at 390
const stats = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('theme');
  await new Promise((r) => setTimeout(r, 1500));
  const rows = [...document.querySelectorAll('.sheet-body #th-audit li')];
  const first = rows[0];
  const spans = first ? [...first.querySelectorAll('.small-note')] : [];
  return spans.map((s) => {
    const r = s.getBoundingClientRect();
    const lh = parseFloat(getComputedStyle(s).lineHeight) || 16;
    return { h: Math.round(r.height), lines: Math.round(r.height / lh), text: s.textContent.trim().slice(0, 24) };
  });
});
check('إحصائية التباين في سطر واحد على 390', stats.every((s) => s.lines <= 1), JSON.stringify(stats));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
