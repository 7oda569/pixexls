// req. 142 — the other direction of the migration story: a file written by a NEWER build.
// An older file gets upgraded and the app says so. A newer one cannot be upgraded, so the honest thing
// is to open it and say that this build does not know its new fields — not to silently treat it as
// current and let the person find out later that something did not survive.
// Everything here goes through the app's own import path (store.importProjectFile), not the migration
// function directly, and the toast is read from the bus the UI listens on.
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
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const out = await p.evaluate(async () => {
  const { store, bus, i18n } = window.__pixexls;
  const toasts = [];
  bus.on('toast', (k) => toasts.push(k));

  // A project written by a build that is ahead of this one: version 99, one field this build has
  // never heard of, and a normal text layer using the current field names.
  const newer = {
    app: 'pixexls',
    kind: 'project',
    formatVersion: 1,
    exportedAt: '2027-02-01T10:00:00.000Z',
    document: {
      name: 'ملف من المستقبل',
      width: 900,
      height: 700,
      version: 99,
      background: 'color',
      backgroundColor: '#ffffff',
      futureThing: { curve: 'bezier', amount: 0.5 },
      layers: [
        { id: 't1', name: 'عنوان', type: 'text', text: 'أهلا', color: '#2563eb', size: 48, x: 20, y: 20, w: 300, h: 80, visible: true, opacity: 1 }
      ]
    }
  };
  const resNewer = await store.importProjectFile(JSON.stringify(newer));
  await new Promise((r) => setTimeout(r, 500));
  const docNewer = store.doc;
  const newerToasts = toasts.slice();

  // Control: an older file still reports the upgrade it applied, and does not claim to be newer.
  toasts.length = 0;
  const older = {
    app: 'pixexls', kind: 'project', formatVersion: 1,
    document: {
      name: 'ملف قديم', width: 400, height: 300, version: 0, background: 'color', backgroundColor: '#ffffff',
      layers: [{ id: 'o1', name: 'نص', type: 'text', text: 'قديم', fill: '#e11d48', fontSize: 32, x: 0, y: 0, w: 200, h: 60, visible: true, opacity: 1 }]
    }
  };
  const resOlder = await store.importProjectFile(JSON.stringify(older));
  await new Promise((r) => setTimeout(r, 500));
  const olderToasts = toasts.slice();

  return {
    newer: {
      ok: !!resNewer.ok,
      migrated: resNewer.migrated || null,
      toasts: newerToasts,
      name: docNewer ? docNewer.name : null,
      size: docNewer ? `${docNewer.width}x${docNewer.height}` : null,
      layers: docNewer ? docNewer.layers.length : 0,
      textColor: docNewer && docNewer.layers[0] ? docNewer.layers[0].color : null
    },
    older: { ok: !!resOlder.ok, migrated: resOlder.migrated || null, toasts: olderToasts },
    words: { ar: i18n.t('fileFromNewer'), upgraded: i18n.t('fileUpgraded'), lang: i18n.getLang() }
  };
});

check('a file from a newer build still opens', out.newer.ok === true, JSON.stringify(out.newer.migrated));
check('the app knows it is newer, not older', !!out.newer.migrated && out.newer.migrated.tooNew === true, JSON.stringify(out.newer.migrated));
check('it reports the version it saw', !!out.newer.migrated && out.newer.migrated.from === 99, `from ${out.newer.migrated && out.newer.migrated.from}`);
check('it did not pretend to migrate it', !!out.newer.migrated && Array.isArray(out.newer.migrated.steps) && out.newer.migrated.steps.length === 0, JSON.stringify(out.newer.migrated && out.newer.migrated.steps));
check('the person is told it came from a newer build', out.newer.toasts.includes('fileFromNewer'), out.newer.toasts.join(','));
check('it does not claim an upgrade it did not do', !out.newer.toasts.includes('fileUpgraded'), out.newer.toasts.join(','));
check('the artwork came through', out.newer.name === 'ملف من المستقبل' && out.newer.size === '900x700' && out.newer.layers === 1, `${out.newer.name} · ${out.newer.size} · ${out.newer.layers} layer(s)`);
check('the layer kept its colour', out.newer.textColor === '#2563eb', String(out.newer.textColor));
check('an older file still reports its upgrade', out.older.toasts.includes('fileUpgraded') && !out.older.toasts.includes('fileFromNewer'), out.older.toasts.join(','));
check('the message is real words in the interface, not a key', !!out.words.ar && out.words.ar !== 'fileFromNewer' && out.words.ar.length > 20, out.words.ar);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
