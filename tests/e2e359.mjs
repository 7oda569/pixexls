// Item 1, flat-image path: the design is flattened, its text read back with OCR, and the eight
// metrics measured over the recognised line boxes — with contrast taken from the pixels themselves.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2500));

// a design with big, high-contrast Arabic text — the OCR has to read it back before measuring
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 1080; s.doc.height = 1080; s.doc.background = '#ffffff';
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const mk = (y, size, fill, text) => {
    const r = s.addLayer('text');
    const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
    // Both colour fields: the text engine prefers `color`, `fill` is the shape/fallback field.
    l.x = 90; l.y = y; l.w = 900; l.h = size * 1.5; l.size = size; l.fill = fill; l.color = fill; l.text = text; l.rev = (l.rev || 0) + 1;
  };
  mk(180, 120, '#111111', 'الأهلي');
  mk(420, 72, '#111111', 'الزمالك');
  mk(700, 56, '#555555', 'استاد القاهرة');
  s.commit('setup');
  window.__pixexls.ui.openSheet('metrics');
});
await new Promise(r => setTimeout(r, 1200));
const flatPixels = await page.evaluate(async () => {
  const ex = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const c = ex.flatten(window.__pixexls.store.doc, { scale: 1, opaque: true });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let dark = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 100 && d[i + 3] > 40) dark++;
  return dark;
});
check('the flattened design actually holds the text', flatPixels > 2000, String(flatPixels));

const alphaGuard = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const ex = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const l = s.doc.layers.find((v) => v.type === 'text');
  const keep = l.opacity;
  delete l.opacity;
  const c = ex.flatten(s.doc, { scale: 1, opaque: true });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let ink = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 100 && d[i + 3] > 40) ink++;
  l.opacity = keep;
  return ink;
});
check('a layer with no opacity set still draws', alphaGuard > 2000, String(alphaGuard));

const before = await page.evaluate(() => ({ rows: document.querySelectorAll('#dm-out [data-metric]').length, btn: !!document.querySelector('#dm-flat') }));
check('the flat-image button is in the panel', before.btn, String(before.btn));

// press it the way a finger would: elementFromPoint, then a real click event on that element
const pressed = await page.evaluate(() => {
  const b = document.querySelector('#dm-flat');
  if (!b) return 'missing';
  const r = b.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (!hit || hit.id !== 'dm-flat') return 'blocked by ' + (hit ? hit.id || hit.className : 'nothing');
  hit.click();
  return 'ok';
});
check('the button is pressable by its own hit-test', pressed === 'ok', pressed);

// OCR takes seconds; wait for the status line to stop saying it is working
let flat = null;
for (let i = 0; i < 40; i++) {
  await new Promise(r => setTimeout(r, 1000));
  flat = await page.evaluate(() => ({
    status: document.querySelector('#dm-flat-status')?.textContent?.trim() || '',
    lines: [...document.querySelectorAll('#dm-flat-lines div')].map((d) => d.textContent.trim()),
    rows: [...document.querySelectorAll('#dm-out [data-metric]')].map((el) => ({
      id: el.getAttribute('data-metric'), status: el.getAttribute('data-status'),
      text: el.textContent.replace(/\s+/g, ' ').trim()
    })),
    verdict: document.querySelector('#dm-out h3')?.textContent?.trim() || ''
  }));
  if (flat.status && !/…/.test(flat.status)) break;
}
console.log('flat status:', flat.status);
console.log('lines:', JSON.stringify(flat.lines));

check('OCR read the image', /اتقرا|read/.test(flat.status) && flat.lines.length >= 1, flat.status);
check('the recognised lines contain the words on the canvas', flat.lines.join(' ').includes('الأهلي') || flat.lines.join(' ').includes('الزمالك'), flat.lines.join(' | '));
check('the eight metrics ran on the OCR boxes', flat.rows.length === 8, flat.rows.map(r => r.id).join(','));
const contrastRow = flat.rows.find(r => r.id === 'contrast');
check('contrast is measured from the pixels', /1[0-9](\.[0-9]+)?:1|[4-9](\.[0-9]+)?:1/.test(contrastRow?.text || ''), contrastRow?.text || '');
check('black on white is not flagged', contrastRow?.status === 'ok', contrastRow?.text || '');
check('a verdict is shown for the flat image', /النتيجة|Verdict/.test(flat.verdict), flat.verdict);

check('no page errors', errs.length === 0, errs.join(' | '));
const passed = results.filter(r => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
