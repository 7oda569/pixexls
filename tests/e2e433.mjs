// The OCR claim in the status panel is "Arabic text extraction on the device". A claim like that is
// only worth anything if it reads a picture back, so this test renders a word onto the document, runs
// the reader from its own panel, and compares what came back with what was drawn.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1000, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });

// A clean, large word on white — the easiest honest input for any reader.
const drawn = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 900; c.height = 300;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 900, 300);
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 120px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('PIXEXLS 2026', 60, 150);
  s.addImageLayer(c.toDataURL('image/png'), 900, 300, 'نص');
  await new Promise((r) => setTimeout(r, 500));
  return { layers: s.doc.layers.length };
});
check('a word is drawn in the document', drawn.layers >= 2, `${drawn.layers} layers`);

const supported = await p.evaluate(async () => {
  const { ocrSupported } = await import('./js/engines/ocr-engine.js');
  return ocrSupported();
});
check('the reader reports itself as available', supported === true);

await p.evaluate(() => window.__pixexls.shell.ui.openSheet('ocr'));
await new Promise((r) => setTimeout(r, 900));
const ready = await p.evaluate(() => {
  const btn = document.querySelector('#ocr-run');
  return { present: !!btn, disabled: btn ? btn.disabled : null };
});
check('the panel has a run button that is not disabled', ready.present && ready.disabled === false, JSON.stringify(ready));

if (ready.present && ready.disabled === false) {
  const t0 = Date.now();
  await p.click('#ocr-run');
  let text = '';
  for (let i = 0; i < 60; i += 1) {
    await new Promise((r) => setTimeout(r, 1000));
    text = await p.evaluate(() => (document.querySelector('#ocr-text') || {}).value || '');
    if (text.trim().length > 3) break;
  }
  const ms = Date.now() - t0;
  const cleaned = text.replace(/\s+/g, ' ').trim().toUpperCase();
  check('the reader returned text at all', cleaned.length > 3, `« ${cleaned.slice(0, 60)} » in ${ms} ms`);
  // The shipped model is Arabic. A Latin word read with it is expected to come back wrong — what the
  // panel must not do is stay silent about that, so the honest checks are: it reads something, and it
  // says which language it reads.
  const note = await p.evaluate(() => (document.querySelector('#ocr-lang-note') || {}).textContent || '');
  check('the panel says it handles both languages', /عربي/.test(note) && /إنجليزي/.test(note), note.trim().slice(0, 90));
  // The point of the English model: a Latin word has to come back as itself.
  check('the Latin word comes back correctly', /PIXE/i.test(cleaned) || /2026/.test(cleaned), cleaned.slice(0, 60));
  const status = await p.evaluate(() => (document.querySelector('#ocr-status') || {}).textContent || '');
  check('the panel reports the run and its confidence', /\d/.test(status), status.trim().slice(0, 80));
  console.log(`      read back: « ${cleaned.slice(0, 40)} » — the reader picked its own language.`);
} else {
  check('the reader could not be run in this browser', false, 'button missing or disabled');
}

// The real promise: an Arabic word, read back. Drawn large and clean, in the Arabic reader's own
// language — if this does not come back, the feature is not there whatever the panel says.
const arabic = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas'); c.width = 900; c.height = 300;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 900, 300);
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 120px Cairo, "Noto Kufi Arabic", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillText('مرحبا', 700, 150);
  s.addImageLayer(c.toDataURL('image/png'), 900, 300, 'عربي');
  await new Promise((r) => setTimeout(r, 600));
  const { recognizeImage } = await import('./js/engines/ocr-engine.js');
  const t0 = Date.now();
  const res = await recognizeImage(c.toDataURL('image/png'), { lang: 'ara' });
  return { ms: Date.now() - t0, text: String((res && (res.text || res.data?.text)) || '').trim(), ok: !!res };
});
check('the Arabic reader returns text', arabic.ok && arabic.text.length > 0, `« ${arabic.text.slice(0, 40)} » in ${arabic.ms} ms`);
check('the Arabic word comes back with Arabic letters', /[\u0621-\u064A]/.test(arabic.text), arabic.text.slice(0, 40));

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
