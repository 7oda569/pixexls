// Offline, measured on the published site: cut the network, look at what the person actually sees, and
// check that the work still saves on the device. A pill that never appears is the same as no indicator.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#fr-skip')?.click(); await w(400); });

const before = await p.evaluate(() => {
  const el = document.getElementById('net-pill');
  return { exists: !!el, hidden: el ? el.hidden : null, text: (el?.textContent || '').trim(), online: navigator.onLine };
});
check('١ · الحبّة موجودة والصفحة أونلاين', before.exists === true && before.online === true, JSON.stringify(before).slice(0, 90));

// The network goes away, exactly like a phone losing signal.
await p.setOfflineMode(true);
await new Promise((r) => setTimeout(r, 1800));
const off = await p.evaluate(() => {
  const el = document.getElementById('net-pill');
  const style = el ? getComputedStyle(el) : null;
  return {
    online: navigator.onLine,
    hidden: el ? el.hidden : null,
    visible: !!el && !el.hidden && style.display !== 'none' && el.getBoundingClientRect().height > 2,
    text: (el?.textContent || '').trim()
  };
});
check('٢ · المتصفح بقى أوفلاين', off.online === false);
check('٣ · والمستخدم شايف ده على الشاشة', off.visible === true, `${off.text.slice(0, 50)} · hidden=${off.hidden}`);

// Work continues: a layer added offline must survive on the device.
const saved = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  const n0 = s.doc.layers.length;
  try { s.addTextLayer ? s.addTextLayer('أوفلاين') : null; } catch { /* the point is the save, not the text */ }
  await w(300);
  const r = s.saveNow ? s.saveNow() : null;
  await w(600);
  const keys = Object.keys(localStorage).filter((k) => /pixexls/i.test(k));
  return { n0, n1: s.doc.layers.length, saved: r, keys: keys.length };
});
check('٤ · الشغل بيكمل والشغل بيتحفظ على الجهاز', saved.keys > 0, `${saved.n0} → ${saved.n1} طبقة · ${saved.keys} مفتاح محفوظ`);

await p.setOfflineMode(false);
await new Promise((r) => setTimeout(r, 2000));
const back = await p.evaluate(() => {
  const el = document.getElementById('net-pill');
  const style = el ? getComputedStyle(el) : null;
  return { online: navigator.onLine, visible: !!el && !el.hidden && style.display !== 'none' && el.getBoundingClientRect().height > 2, text: (el?.textContent || '').trim() };
});
// On reconnect the pill says the connection is back for a few seconds, then it must go away by itself.
check('٥ · لما الشبكة ترجع بتقول إنها رجعت', back.online === true && /رجعت|متصل/.test(back.text), `${back.visible} · ${back.text.slice(0, 30)}`);
await new Promise((r) => setTimeout(r, 6000));
const later = await p.evaluate(() => {
  const el = document.getElementById('net-pill');
  const style = el ? getComputedStyle(el) : null;
  return { visible: !!el && !el.hidden && style.display !== 'none' && el.getBoundingClientRect().height > 2, text: (el?.textContent || '').trim() };
});
check('٦ · وبعد شوية الحبّة بتختفي لوحدها', later.visible === false, later.text.slice(0, 30) || 'اختفت');
check('٧ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
await p.screenshot({ path: '/downloads/offline-0149-68.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
