// QA14738 fixes: pattern cards carry a real preview before pressing, field borders reach 3:1 and
// placeholders 4.5:1, the document tabs sit under the scrim, and visual similarity (243) is findable.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

// 1) pattern cards: a canvas inside every card, before anything is pressed, with real pixels.
const cards = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('patterns');
  await new Promise((r) => setTimeout(r, 1400));
  const body = document.querySelector('.sheet-body');
  const boxes = [...body.querySelectorAll('[data-pt-prev]')];
  const painted = boxes.map((b) => {
    const c = b.querySelector('canvas');
    if (!c) return 0;
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n += 1;
    return Math.round((n / (c.width * c.height)) * 100);
  });
  return { cards: boxes.length, painted };
});
check('كل كارت نمط فيه معاينة قبل أي ضغط', cards.cards === 6 && cards.painted.every((p) => p > 1), `${cards.cards} كارت · نسبة البكسلات المرسومة ${cards.painted.join(',')}%`);

// 2) contrast of placeholder and border on the real fields.
const contrast = await page.evaluate(() => {
  const lum = (rgb) => {
    const m = rgb.match(/[\d.]+/g).slice(0, 3).map((v) => Number(v) / 255);
    const f = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]);
  };
  const ratio = (a, b) => { const la = lum(a), lb = lum(b); const hi = Math.max(la, lb), lo = Math.min(la, lb); return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100; };
  const out = {};
  const probe = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const cs = getComputedStyle(el);
    const ph = getComputedStyle(el, '::placeholder');
    return { ph: ratio(ph.color, cs.backgroundColor), border: ratio(cs.borderTopColor, cs.backgroundColor), bg: cs.backgroundColor };
  };
  for (const id of ['as-q', 'dock-layer-search', 'ai-input', 'doc-name']) out[id] = probe(id);
  return out;
});
// The sheets that own these fields are not open yet, so open them one at a time and re-measure.
const fieldIds = ['as-q', 'dock-layer-search'];
const openAndProbe = async (sheet, ids) => page.evaluate(async (sheetName, list) => {
  window.__pixexls.shell.ui.closeSheet?.();
  window.__pixexls.shell.ui.openSheet(sheetName);
  await new Promise((r) => setTimeout(r, 900));
  const lum = (rgb) => {
    const m = rgb.match(/[\d.]+/g).slice(0, 3).map((v) => Number(v) / 255);
    const f = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]);
  };
  const ratio = (a, b) => { const la = lum(a), lb = lum(b); const hi = Math.max(la, lb), lo = Math.min(la, lb); return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100; };
  const out = {};
  for (const id of list) {
    const el = document.getElementById(id);
    if (!el) { out[id] = null; continue; }
    const cs = getComputedStyle(el);
    out[id] = { ph: ratio(getComputedStyle(el, '::placeholder').color, cs.backgroundColor), border: ratio(cs.borderTopColor, cs.backgroundColor) };
  }
  return out;
}, sheet, ids);
const asFields = await openAndProbe('assetSearch', ['as-q']);
const decisionsField = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  window.__pixexls.shell.ui.openSheet('decisions');
  await new Promise((r) => setTimeout(r, 900));
  const el = document.querySelector('[data-dc-note]');
  if (!el) return null;
  const lum = (rgb) => { const m = rgb.match(/[\d.]+/g).slice(0, 3).map((v) => Number(v) / 255); const f = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
  const ratio = (a, b) => { const la = lum(a), lb = lum(b); const hi = Math.max(la, lb), lo = Math.min(la, lb); return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100; };
  const cs = getComputedStyle(el);
  return { ph: ratio(getComputedStyle(el, '::placeholder').color, cs.backgroundColor), border: ratio(cs.borderTopColor, cs.backgroundColor) };
});
check('placeholder حقول البحث فوق 4.5:1', asFields['as-q'] && asFields['as-q'].ph >= 4.5 && decisionsField && decisionsField.ph >= 4.5, JSON.stringify({ as_q: asFields['as-q'], note: decisionsField }));
check('وحدود الحقول فوق 3:1', asFields['as-q'] && asFields['as-q'].border >= 3 && decisionsField && decisionsField.border >= 3, JSON.stringify({ as_q: asFields['as-q']?.border, note: decisionsField?.border }));

// 3) the document tabs go under the scrim while a panel is open.
const tabs = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('patterns');
  await new Promise((r) => setTimeout(r, 700));
  const strip = document.getElementById('doc-tabs');
  const scrim = document.querySelector('.scrim, .sheet-scrim, [class*="scrim"]');
  const z = (el) => (el ? Number(getComputedStyle(el).zIndex) || 0 : null);
  return { tabs: z(strip), scrim: z(scrim), open: document.body.classList.contains('sheet-open') };
});
check('#doc-tabs تحت الـscrim والشيت مفتوح', tabs.tabs < tabs.scrim, `tabs=${tabs.tabs} · scrim=${tabs.scrim}`);

// 4) 243 is findable: the palette finds it by «تشابه», and the panel has a similarity mode that works.
const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  const out = {};
  for (const q of ['تشابه', 'مشابه', 'similar']) {
    window.__pixexls.shell.openPalette();
    await new Promise((r) => setTimeout(r, 250));
    const i = document.querySelector('#cp-input');
    i.value = q;
    i.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 250));
    out[q] = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
    window.__pixexls.shell.closePalette();
  }
  return out;
});
check('البحث بيلاقي التشابه بـ«تشابه» و«مشابه» و«similar»', Object.values(search).every((l) => l.some((x) => /تشابه|similarity|similar/i.test(x))), JSON.stringify(search).slice(0, 220));

const similar = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP8z8Dwn4GBgYGJAQoAHgQCAZcQ2bQAAAAASUVORK5CYII=';
  store.addImageLayer(png, 400, 400, 'صورة أولى');
  store.addImageLayer(png, 400, 300, 'صورة تانية');
  window.__pixexls.shell.ui.openSheet('assetSearch');
  await new Promise((r) => setTimeout(r, 1200));
  const body = document.querySelector('.sheet-body');
  const hasMode = !!body.querySelector('#as-m-similar');
  body.querySelector('#as-m-similar')?.click();
  await new Promise((r) => setTimeout(r, 800));
  const title = body.querySelector('#as-title')?.textContent?.trim() || '';
  const rows = body.querySelectorAll('#as-list li').length;
  const state = body.querySelector('#as-state')?.textContent?.trim() || '';
  return { hasMode, title, rows, state };
});
check('وزرار «تشابه بصري» بيرجّع أقرب الصور', similar.hasMode && /شبه/.test(similar.title) && similar.rows >= 1, `${similar.title} · ${similar.rows} صف`);

const dupes = await page.evaluate(() => {
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
});
check('مفيش معرّفات مكرّرة', dupes.length === 0, dupes.join(',') || 'none');
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');

console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
