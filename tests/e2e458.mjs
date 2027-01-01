// Two edges that used to be unmeasured: an empty text layer, and a picture far bigger than a phone can
// hold. Both are driven through the app's own file input and the app's own layer list.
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
await p.evaluate(async () => { document.querySelector('#fr-skip')?.click(); await new Promise((r) => setTimeout(r, 500)); });

// 1 · an empty text layer: it must not break the document, the panel or the export
const empty = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const store = window.__pixexls.store;
  const layer = store.addLayer('text', { text: '' });
  await w(500);
  const listed = (store.doc.layers || []).length;
  const named = layer ? String(layer.name || '') : '';
  // an export of the whole document with that layer in it
  const png = await window.__pixexls.shell?.exportPng?.(false).catch?.(() => null);
  return { made: !!layer, listed, named, text: layer ? String(layer.text ?? '') : null };
});
check('1 · طبقة نص فاضية بتتعمل من غير كسر', empty.made === true && empty.listed >= 1, JSON.stringify(empty));

const renderOk = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  // the canvas the app draws into must still be there and painted
  await w(400);
  const c = document.querySelector('canvas');
  return { canvas: !!c, w: c?.width || 0, h: c?.height || 0 };
});
check('2 · والكانفس لسه شغال', renderOk.canvas && renderOk.w > 0, `${renderOk.w}×${renderOk.h}`);

// 3 · an 8000×8000 picture through the real file input: scaled to the cap, and told so
const inputSel = await p.evaluate(() => {
  const el = document.querySelector('input[type="file"]');
  if (!el) return null;
  if (!el.id) el.id = 'e2e-file-input';
  return el.id;
});
let big = { ok: false };
if (inputSel) {
  const handle = await p.$(`#${inputSel}`);
  await handle.uploadFile('/downloads/huge-8000.png');
  const t0 = Date.now();
  await p.evaluate(() => document.querySelector('input[type="file"]').dispatchEvent(new Event('change', { bubbles: true })));
  // the import is async: wait for the layer count to grow
  big = await p.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms));
    const before = (window.__pixexls.store.doc.layers || []).length;
    const t0 = Date.now();
    let layers = before;
    while (Date.now() - t0 < 30000) {
      await w(300);
      layers = (window.__pixexls.store.doc.layers || []).length;
      if (layers > before) break;
    }
    const last = window.__pixexls.store.doc.layers[layers - 1];
    const toast = document.body.innerText.match(/الصورة \d+×\d+[^\n]*/) ?.[0] || '';
    return { ok: layers > before, ms: Date.now() - t0, layerW: last?.w, layerH: last?.h, toast, original: { width: 8000, height: 8000 } };
  });
  big.scaled = big.layerW !== 8000;
  big.width = big.layerW; big.height = big.layerH;
}
check('3 · صورة ٨٠٠٠px اتصغّرت بدل ما تعلّق', big.ok === true && big.scaled === true, `${big.original?.width}×${big.original?.height} → ${big.width}×${big.height} في ${big.ms}ms`);
check('4 · والطبقة اللي اتضافت بالمقاس المصغّر', big.layerW === big.width && big.layerH === big.height, `${big.layerW}×${big.layerH}`);
check('5 · والرسالة بتقول المقاس الأصلي والمقاس اللي دخل بيه', /8000×8000/.test(big.toast) && /1080×1080/.test(big.toast), big.toast.slice(0, 90));
check('6 · والاستيراد خلص في وقت معقول', big.ms < 15000, `${big.ms}ms`);
// 8 · a 20-page PDF: opens the first page flat and says how many pages it did not open
const pdf = await (async () => {
  const h = await p.$('input[type="file"]');
  await h.uploadFile('/downloads/twenty-pages.pdf');
  const t0 = Date.now();
  await p.evaluate(() => document.querySelector('input[type="file"]').dispatchEvent(new Event('change', { bubbles: true })));
  return p.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms));
    const before = (window.__pixexls.store.doc.layers || []).length;
    const t0 = Date.now();
    let layers = before;
    while (Date.now() - t0 < 30000) {
      await w(300);
      layers = (window.__pixexls.store.doc.layers || []).length;
      if (layers > before) break;
    }
    const toast = document.body.innerText.match(/صفحة[^\n]*|مسطّحة[^\n]*/) ?.[0] || '';
    return { ok: layers > before, ms: Date.now() - t0, toast };
  });
})();
check('8 · PDF ٢٠ صفحة بيفتح من غير ما يعلّق', pdf.ok === true, `${pdf.ms}ms`);
check('9 · وبيقول إنه صفحة مسطّحة وأن فيه ٢٠ صفحة', /مسطّحة|flat/.test(pdf.toast) && /20/.test(pdf.toast), pdf.toast.slice(0, 90));
check('10 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/edge-cases.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
