// The compressed PSD, through the app: the export panel offers the switch, the file it writes is smaller,
// and our own reader gets the same layers and names back out of it. Canvas work needs a browser, so this
// runs against the site rather than in node.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 2500));

// a document with real content, then the export panel opened from ☰
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(500);
  const store = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 600; c.height = 600;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 600, 600); g.addColorStop(0, '#123456'); g.addColorStop(1, '#fedcba');
  x.fillStyle = g; x.fillRect(0, 0, 600, 600);
  for (let i = 0; i < 1500; i += 1) { x.fillStyle = `rgba(${Math.random() * 255 | 0},${Math.random() * 255 | 0},${Math.random() * 255 | 0},.5)`; x.fillRect(Math.random() * 600, Math.random() * 600, 5, 5); }
  store.addImageLayer(c.toDataURL('image/png'), 600, 600, 'صورة');
  store.addLayer('text', { text: 'عنوان' });
  await w(500);
  await window.__pixexls.ui.openSheet('export'); await w(900);
});

const ui = await p.evaluate(() => {
  const box = document.querySelector('#ex-psd-zip');
  return { has: !!box, checked: !!box && box.checked, label: box ? box.parentElement.textContent.trim() : '' };
});
check('1 · لوحة التصدير فيها مفتاح «PSD مضغوط»', ui.has === true && ui.checked === true, ui.label.slice(0, 60));

const sizes = await p.evaluate(async () => {
  const store = window.__pixexls.store;
  // The exporter is what the button calls; measuring it directly avoids intercepting a download.
  const { exportPsd } = await import(new URL('js/engines/export-engine.js', location.href).href);
  const plain = await exportPsd(store.doc, { compressed: false });
  const zip = await exportPsd(store.doc, { compressed: true });
  const plainBytes = plain.blob.size;
  const zipBytes = zip.blob.size;
  // Round-trip through the app's own PSD import, which is the path a person's file takes.
  const beforeNames = (store.doc.layers || []).map((l) => l.name);
  const file = new File([zip.blob], 'roundtrip.psd', { type: 'image/vnd.adobe.photoshop' });
  const res = await window.__pixexls.ui.importImageFile(file);
  await new Promise((r) => setTimeout(r, 800));
  const afterNames = (store.doc.layers || []).map((l) => l.name);
  const added = afterNames.filter((n) => !beforeNames.includes(n));
  return { plainBytes, zipBytes, ok: !!(res && res.ok), err: res && res.reason || '', added, beforeCount: beforeNames.length, afterCount: afterNames.length };
});
check('2 · الملف المضغوط أصغر فعلًا', sizes.zipBytes > 0 && sizes.zipBytes < sizes.plainBytes, `${sizes.plainBytes} → ${sizes.zipBytes} بايت (${Math.round((1 - sizes.zipBytes / sizes.plainBytes) * 100)}%)`);
check('3 · والمضغوط بيتفتح تاني باستيراد البرنامج', sizes.ok === true, sizes.err);
check('4 · والطبقات رجعت (اتضافت على الموجود)', sizes.added.length >= 1, `${sizes.beforeCount} → ${sizes.afterCount}: ${sizes.added.join(' · ')}`);
check('5 · والأسماء العربية زي ما هي', sizes.added.some((n) => /صورة|عنوان/.test(n)), sizes.added.join(' · '));
check('6 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
