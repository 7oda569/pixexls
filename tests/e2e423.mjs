// req. 273 — the data on the device has a version of its own, and the migration that upgrades it has
// to be proven on the published site, not just present in a file. Everything here goes through the
// real boot path (set storage → reload → read storage), never by calling migrateData directly:
// a test that calls the function itself would pass even if the app never called it.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1100, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(async () => {
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    if (window.caches) { const k = await caches.keys(); await Promise.all(k.map((x) => caches.delete(x))); }
  } catch { /* nothing cached */ }
});

// A device that has been used for a while on an older build: no data version at all, an approvals
// record whose fields are the wrong types, and a permissions record with a non-boolean in it.
await p.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('pixexls.onboarded', String(Date.now()));
  localStorage.setItem('pixexls.approvals.v1', JSON.stringify({ levels: 'bad', log: 'nope' }));
  localStorage.setItem('pixexls.aiPermissions.v1', JSON.stringify({ a: true, b: 'yes', c: false }));
});
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 3000));

const first = await p.evaluate(() => {
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return 'unreadable'; } };
  const banner = document.querySelector('#migration-banner');
  return {
    version: localStorage.getItem('pixexls.dataVersion'),
    approvals: read('pixexls.approvals.v1'),
    perms: read('pixexls.aiPermissions.v1'),
    last: read('pixexls.lastMigration'),
    banner: banner ? { text: banner.textContent.trim(), hasButton: !!banner.querySelector('#mig-ok') } : null
  };
});

check('the device data was moved to the current version', first.version === '2', `dataVersion = ${first.version}`);
check('the approvals record was repaired, not deleted', !!first.approvals && typeof first.approvals === 'object' && typeof first.approvals.levels === 'object' && Array.isArray(first.approvals.log), JSON.stringify(first.approvals));
check('the permissions record kept the booleans and dropped the rest', !!first.perms && first.perms.a === true && first.perms.c === false && !('b' in first.perms), JSON.stringify(first.perms));
check('the move was recorded with both ends', !!first.last && first.last.from === 1 && first.last.to === 2, JSON.stringify(first.last));
check('the person was told, in words', !!first.banner && /نسخة 1 لنسخة 2/.test(first.banner.text) && /مفيش حاجة اتمسحت/.test(first.banner.text), first.banner && first.banner.text);
check('the notice can be dismissed', !!first.banner && first.banner.hasButton === true);

// The button is pressed from the interface, not removed by the test.
const clicked = await p.evaluate(() => {
  const btn = document.querySelector('#migration-banner #mig-ok');
  if (!btn) return 'no button';
  btn.click();
  return document.querySelector('#migration-banner') ? 'still there' : 'gone';
});
check('pressing «تمام» takes the notice away', clicked === 'gone', clicked);

// Second boot on a device already at the current version: nothing runs, nothing is rewritten.
const before = first.last && first.last.at;
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 3000));
const second = await p.evaluate(() => {
  let last = null;
  try { last = JSON.parse(localStorage.getItem('pixexls.lastMigration')); } catch { /* none */ }
  return { version: localStorage.getItem('pixexls.dataVersion'), last, banner: !!document.querySelector('#migration-banner') };
});
check('a device already up to date is left alone', second.version === '2', `dataVersion = ${second.version}`);
check('the second boot does not re-run the migration', !!second.last && second.last.at === before, `${before} → ${second.last && second.last.at}`);
check('and it does not show the notice again', second.banner === false);

// Unreadable data is left exactly as it was: a migration that cannot understand something must not
// delete it. The version still moves forward so the device is not stuck retrying forever.
await p.evaluate(() => {
  localStorage.setItem('pixexls.dataVersion', '1');
  localStorage.setItem('pixexls.approvals.v1', '{oops');
  localStorage.setItem('pixexls.aiPermissions.v1', 'not json either');
});
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 3000));
const third = await p.evaluate(() => ({
  version: localStorage.getItem('pixexls.dataVersion'),
  approvals: localStorage.getItem('pixexls.approvals.v1'),
  perms: localStorage.getItem('pixexls.aiPermissions.v1'),
  app: !!window.__pixexls && !!window.__pixexls.store && !!window.__pixexls.store.doc
}));
check('unreadable data is left exactly as it was', third.approvals === '{oops' && third.perms === 'not json either', `${third.approvals} | ${third.perms}`);
check('the device is not stuck retrying, and the app still boots', third.version === '2' && third.app === true, `dataVersion = ${third.version} · app ${third.app ? 'up' : 'down'}`);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
