// req. 341 — a first visitor must be met with the three-step card, and its "don't show again" must stick.
// Visibility is read from the box and the paint (rect, opacity, and whether a tap at its centre lands on
// it): offsetParent is null for a fixed-position element, so the obvious check reports a visible card as
// hidden. That mistake was made once already while measuring this card.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(async () => {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    if (window.caches) { const k = await caches.keys(); await Promise.all(k.map((x) => caches.delete(x))); }
  } catch { /* nothing cached */ }
  localStorage.clear();
});
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2800));

const card = await p.evaluate(() => {
  const el = document.getElementById('first-run');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const hit = document.elementFromPoint(Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2));
  return {
    present: true,
    w: Math.round(r.width),
    h: Math.round(r.height),
    display: cs.display,
    opacity: cs.opacity,
    topmost: !!hit && (hit === el || el.contains(hit)),
    text: el.textContent.replace(/\s+/g, ' ').trim(),
    buttons: [...el.querySelectorAll('button')].map((b2) => `${b2.id || 'btn'}|${b2.textContent.trim()}`)
  };
});
check('a new visitor gets the welcome card', card.present === true);
check('and it is actually on screen', card.present && card.w > 200 && card.h > 200 && card.opacity === '1' && card.topmost, `${card.w}x${card.h} · opacity ${card.opacity}`);
check('it names the three steps', /٣ خطوات|3 steps/.test(card.text || ''), (card.text || '').slice(0, 60));
check('it offers the size presets', (card.buttons || []).some((t) => /1080×1080/.test(t)), (card.buttons || []).join(' · '));
check('it offers a way to stop seeing it', (card.buttons || []).some((t) => /متظهرش|again/i.test(t)), (card.buttons || []).join(' · '));

// The dismiss button, pressed for real.
const dismissed = await p.evaluate(() => {
  const el = document.getElementById('first-run');
  const btn = [...el.querySelectorAll('button')].find((b2) => /متظهرش|again/i.test(b2.textContent) || b2.id === 'fr-skip');
  if (!btn) return { found: false };
  btn.click();
  return { found: true, label: btn.textContent.trim() };
});
await new Promise((r) => setTimeout(r, 700));
check('the dismiss button exists and was pressed', dismissed.found === true, dismissed.label || '');
const gone = await p.evaluate(() => ({ present: !!document.getElementById('first-run'), flag: !!localStorage.getItem('pixexls.onboarded') }));
check('the card goes away when dismissed', gone.present === false);
check('and the choice is remembered', gone.flag === true);

await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
const afterReload = await p.evaluate(() => !!document.getElementById('first-run'));
check('it does not come back on the next visit', afterReload === false);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
