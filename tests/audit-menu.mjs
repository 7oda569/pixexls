// Every item in the menu, pressed on the published site: does it open a panel, or act on the document,
// or do nothing at all? A button that does nothing is the one thing the user's rules forbid. The audit
// presses from the interface and watches the store — it never reads the source to decide.
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = [];
p.on('pageerror', (e) => errs.push(String(e.message || e)));
await p.setViewport({ width: 1280, height: 900 });
// Exports are actions too: allow the download so it can be counted instead of silently blocked.
const cdp = await p.target().createCDPSession();
let downloads = 0;
try {
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: '/tmp/dl' });
  cdp.on('Browser.downloadWillBegin', () => { downloads += 1; });
} catch { /* older protocol: downloads stay blocked, the rest still measures */ }
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#fr-skip')?.click(); await w(400); });

const items = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  await window.__pixexls.ui.openSheet('menu'); await w(700);
  const list = [...document.querySelectorAll('[data-menu-run]')].map((el) => ({ id: el.dataset.menuRun, label: (el.textContent || '').trim() }));
  document.querySelector('#sheet-close')?.click(); await w(200);
  return list;
});

const results = [];
for (const it of items) {
  const before = errs.length;
  const dlBefore = downloads;
  const r = await p.evaluate(async (id) => {
    const w = (ms) => new Promise((r2) => setTimeout(r2, ms));
    const read = () => {
      const s = window.__pixexls.store;
      const h = s.history && typeof s.history.length === 'number' ? s.history.length : (s.history && s.history.list ? s.history.list().length : -1);
      const sh = window.__pixexls.shell;
      return JSON.stringify({
        h,
        layers: s.doc.layers.length,
        pages: (s.doc.pages || []).length,
        zoom: Math.round((s.view && s.view.zoom ? s.view.zoom : 1) * 1000),
        sheet: (document.querySelector('#sheet-title')?.textContent || '').trim(),
        toast: (document.querySelector('.toast, #toast')?.textContent || '').trim().slice(0, 40),
        sel: (s.selectionIds ? s.selectionIds().join(',') : '') + '|' + JSON.stringify((s.selection && s.selection.bounds) || null),
        side: (sh && sh.els && sh.els.sideBody ? sh.els.sideBody.textContent.length : -1),
        bottom: (sh && sh.els && sh.els.bottomBody ? sh.els.bottomBody.textContent.length : -1),
        dock: (sh && sh.docked ? sh.docked.side + '/' + sh.docked.bottom : ''),
        cls: document.body.className
      });
    };
    document.querySelector('#sheet-close')?.click(); await w(120);
    await window.__pixexls.ui.openSheet('menu'); await w(250);
    const btn = document.querySelector(`[data-menu-run="${id}"]`);
    if (!btn) return { opened: false, title: '', bodyChars: 0, missing: true, changed: false, changedKeys: [] };
    const beforeSig = JSON.parse(read());
    btn.click();
    await w(620);
    const afterSig = JSON.parse(read());
    const title = (document.querySelector('#sheet-title')?.textContent || '').trim();
    const body = document.querySelector('#sheet-body');
    const changedKeys = Object.keys(afterSig).filter((k) => beforeSig[k] !== afterSig[k]);
    return {
      opened: !!body && title !== 'القائمة' && title !== 'Menu',
      title,
      bodyChars: (body?.textContent || '').trim().length,
      buttons: body ? body.querySelectorAll('button, input, select').length : 0,
      changed: changedKeys.length > 0,
      changedKeys
    };
  }, it.id);
  results.push({ ...it, ...r, downloaded: downloads - dlBefore, errors: errs.slice(before) });
  await p.evaluate(() => document.querySelector('#sheet-close')?.click());
}

writeFileSync('/tmp/menu-audit.json', JSON.stringify(results, null, 1));
const dead = results.filter((r) => r.missing || (!r.opened && !r.changed && !r.downloaded));
const empty = results.filter((r) => r.opened && r.bodyChars < 40);
const broken = results.filter((r) => r.errors.length);
console.log(JSON.stringify({
  total: results.length,
  opened: results.filter((r) => r.opened).length,
  acted: results.filter((r) => !r.opened && (r.changed || r.downloaded)).length,
  downloaded: results.filter((r) => r.downloaded).map((d) => `${d.id} ${d.label}`),
  dead: dead.map((d) => `${d.id} ${d.label}`),
  empty: empty.map((d) => `${d.id} ${d.label} (${d.bodyChars})`),
  broken: broken.map((d) => `${d.id} ${d.label}: ${d.errors[0]}`)
}, null, 1));
await b.close();
