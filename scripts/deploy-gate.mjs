// Deploy gate — run after every push, before telling anyone the site is up.
// It opens the published page in a clean browser and answers four questions:
//   1. does the app actually boot (window.__pixexls, editor screen, boot skeleton gone)?
//   2. did the canvas draw anything?
//   3. does one real button respond to a real tap?
//   4. were there zero 4xx/5xx responses, and does every chunk index.html names return 200?
//   5. does the published site report one version in both status.js and sw.js?
// Exit code 0 = the site is usable. Anything else = do not tell anyone to open it.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const fails = [];
const note = (ok, name, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fails.push(`${name}${detail ? ': ' + detail : ''}`); };

// 4a. every chunk the page names must exist
const html = await (await fetch(`${BASE}/index.html`, { cache: 'no-cache' })).text();
const mainSrc = await (await fetch(`${BASE}/js/build/main.js`, { cache: 'no-cache' })).text();
const refs = new Set();
for (const m of html.matchAll(/(js\/build\/[A-Za-z0-9._-]+\.js)/g)) refs.add(m[1]);
for (const m of mainSrc.matchAll(/["']\.\/([A-Za-z0-9._-]+\.js)["']/g)) refs.add('js/build/' + m[1]);
const missing = [];
for (const ref of refs) {
  const r = await fetch(`${BASE}/${ref}`, { cache: 'no-cache' });
  if (r.status !== 200) missing.push(`${ref} ${r.status}`);
}
note(refs.size > 5 && missing.length === 0, 'every referenced chunk exists', `${refs.size} files${missing.length ? ' · missing ' + missing.slice(0, 3).join(', ') : ''}`);

// 1-3. a clean browser, no service worker, no cache
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const bad = [];
page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url().split('/').pop()}`); });
page.on('pageerror', (e) => bad.push('pageerror ' + String(e).slice(0, 80)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load', timeout: 60000 });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 3500));

const boot = await page.evaluate(() => ({
  app: !!window.__pixexls,
  screen: document.getElementById('app')?.dataset.screen || null,
  skeleton: !!document.getElementById('boot'),
  // A new document is transparent, so "painted pixels" is the wrong question. The real one is whether
  // the editor has a document and a live drawing surface behind it.
  doc: (() => { const d = window.__pixexls?.store?.doc; return d ? { w: d.width, h: d.height, layers: d.layers.length } : null; })(),
  view: (() => { const c = document.getElementById('view'); return c ? { w: c.width, h: c.height, box: Math.round(c.getBoundingClientRect().width) } : null; })()
}));
note(boot.app, 'the app booted (window.__pixexls exists)');
note(boot.screen === 'editor' && !boot.skeleton, 'the editor screen is up and the boot skeleton is gone', JSON.stringify({ screen: boot.screen, skeleton: boot.skeleton }));
note(!!boot.doc && boot.doc.w > 0 && boot.doc.layers > 0, 'a document is loaded with layers', JSON.stringify(boot.doc));
note(!!boot.view && boot.view.w > 0 && boot.view.box > 100, 'the drawing surface is real and on screen', JSON.stringify(boot.view));

const tap = await page.evaluate(async () => {
  const btn = [...document.querySelectorAll('#app button, #app [role="button"]')].find((b) => {
    const r = b.getBoundingClientRect();
    if (r.width < 24 || r.height < 24 || r.top < 0 || r.bottom > innerHeight) return false;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit && (hit === b || b.contains(hit));
  });
  if (!btn) return { ok: false, why: 'no reachable button' };
  const before = document.querySelector('#sheet')?.getBoundingClientRect().height || 0;
  btn.click();
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => requestAnimationFrame(r));
    const h = document.querySelector('#sheet')?.getBoundingClientRect().height || 0;
    if (h > 80 && h !== before) return { ok: true, id: btn.id || btn.textContent.trim().slice(0, 16) };
  }
  return { ok: false, why: 'the button did nothing' };
});
note(tap.ok, 'one real button responds to a real tap', JSON.stringify(tap));
note(bad.length === 0, 'zero failed requests', bad.slice(0, 3).join(' · '));

// 8. one version on the published site: the number the About sheet shows and the number the worker
// caches under must be the same. They drifted twice while every other check was green.
const appV = ((await (await fetch(`${BASE}/js/core/status.js`, { cache: 'no-cache' })).text()).match(/VERSION\s*=\s*'([^']+)'/) || [])[1];
const swV = ((await (await fetch(`${BASE}/sw.js`, { cache: 'no-cache' })).text()).match(/VERSION\s*=\s*'pixexls-([^']+)'/) || [])[1];
note(!!appV && appV === swV, 'the published version is one number', `status.js ${appV || '?'} · sw.js ${swV || '?'}`);
await browser.close();
console.log(fails.length ? `\nGATE FAILED (${fails.length}) — do not tell anyone the site is up.` : '\nGATE PASSED — the published site opens and answers.');
process.exit(fails.length ? 1 : 0);
