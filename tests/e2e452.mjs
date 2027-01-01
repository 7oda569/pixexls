// A brand-new visitor must never be told their saved data was updated: they have none. The version is
// still written so the next boot is a no-op, and a device that really did hold older data still gets
// the honest banner. Everything here goes through the real boot path (set storage → reload → read).
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'load' });
await p.evaluate(async () => {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    if (window.caches) { const k = await caches.keys(); await Promise.all(k.map((x) => caches.delete(x))); }
  } catch { /* nothing cached */ }
});

// 1 · a device that has never saved anything
await p.evaluate(() => localStorage.clear());
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 3000));
const fresh = await p.evaluate(() => ({
  banner: !!document.querySelector('#migration-banner'),
  version: Number(localStorage.getItem('pixexls.dataVersion')),
  body: document.body.innerText.slice(0, 400)
}));
check('1 · أول زيارة: مفيش إشعار «اتحدّثت بياناتك»', fresh.banner === false, `version=${fresh.version}`);
check('2 · ومفيش أي كلام عن ترحيل في الصفحة', !/اتحدّثت|اتعادت|moved from version/.test(fresh.body));
check('3 · لكن نسخة البيانات اتكتبت صامتة', fresh.version === 2, String(fresh.version));

// 4 · the next boot on that same device is a no-op
const again = await p.evaluate(async () => {
  const { migrateData } = await import(new URL('js/engines/data-migrations.js', location.href).href);
  const r = migrateData();
  return { changed: r.changed, fresh: !!r.fresh };
});
check('4 · تاني تشغيل مش بيعمل حاجة', again.changed === false && again.fresh === false, JSON.stringify(again));

// 5 · a device that really held older data still hears about it
await p.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('pixexls.onboarded', String(Date.now()));
  localStorage.setItem('pixexls.approvals.v1', JSON.stringify({ levels: { geometry: 'risky' }, log: [] }));
});
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 3000));
const used = await p.evaluate(() => ({
  banner: document.querySelector('#migration-banner')?.innerText || '',
  version: Number(localStorage.getItem('pixexls.dataVersion'))
}));
check('5 · جهاز فيه بيانات قديمة: الإشعار ظاهر', /اتحدّثت|moved/.test(used.banner), used.banner.replace(/\n/g, ' ').slice(0, 80));
check('6 · وبيقول إن مفيش حاجة اتمسحت', /اتمسحت|deleted/.test(used.banner));
check('7 · والنسخة اتحدّثت لـ٢', used.version === 2, String(used.version));
check('8 · مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
