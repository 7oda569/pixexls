// req. 271 — the backward-compatibility promise, tested instead of written: a project saved by an older
// build must still open, and it must open the same. The fixture is a version-0 document using the old
// field names (text stored `fill`/`fontSize`, a raster layer with no ops), fed through the app's own
// import path, not through the migration function directly.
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
  const s = window.__pixexls.store;
  // A file as an older build would have written it: version 0, no ops, text with fill/fontSize.
  const legacy = {
    app: 'pixexls',
    kind: 'project',
    formatVersion: 1,
    exportedAt: '2025-06-01T10:00:00.000Z',
    document: {
      name: 'ملف قديم',
      width: 800,
      height: 600,
      version: 0,
      background: 'color',
      backgroundColor: '#ffffff',
      layers: [
        { id: 'old-text', name: 'عنوان', type: 'text', text: 'مرحبا', fill: '#e11d48', fontSize: 64, x: 40, y: 40, w: 400, h: 100, visible: true, opacity: 1 },
        { id: 'old-raster', name: 'رسم', type: 'raster', x: 0, y: 0, w: 200, h: 200, visible: true, opacity: 1 }
      ]
    }
  };
  const before = { version: s.doc.version, layers: s.doc.layers.length };
  const res = await s.importProjectFile(JSON.stringify(legacy));
  await new Promise((r) => setTimeout(r, 600));
  const doc = s.doc;
  const text = doc.layers.find((l) => l.type === 'text');
  const raster = doc.layers.find((l) => l.type === 'raster');
  return {
    before,
    result: res && typeof res === 'object' ? { ok: res.ok, migrated: res.migrated, reason: res.reason } : String(res),
    after: { version: doc.version, layers: doc.layers.length, name: doc.name, w: doc.width, h: doc.height },
    text: text ? { color: text.color, size: text.size, rotation: text.rotation } : null,
    rasterOps: raster ? Array.isArray(raster.ops) : null,
    frames: Array.isArray(doc.frames),
    guides: Array.isArray(doc.guides)
  };
});

check('the old file opens', out.result.ok === true, JSON.stringify(out.result));
check('the app reports the migration it applied', !!out.result.migrated && out.result.migrated.from === 0 && out.result.migrated.to === 2, JSON.stringify(out.result.migrated));
check('the document reached the current version', out.after.version === 2, `version ${out.before.version} → ${out.after.version}`);
check('both layers are there', out.after.layers === 2, `${out.after.layers} layers`);
check('the size and the name survived', out.after.w === 800 && out.after.h === 600 && out.after.name === 'ملف قديم', `${out.after.w}x${out.after.h} · ${out.after.name}`);
check('old text fields became the current ones', out.text && out.text.color === '#e11d48' && out.text.size === 64, JSON.stringify(out.text));
check('a rotation was filled in', out.text && out.text.rotation === 0);
check('the raster layer got an ops list', out.rasterOps === true);
check('the new document shape is complete', out.frames === true && out.guides === true);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
