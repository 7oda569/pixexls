// Print preflight (item 69), measured from the document, not from the screen:
//  - a 40px file blown up to 700px on A4 is reported at its real dpi, with the pixels it needs;
//  - a text layer set in a font the app does not have is a blocking problem;
//  - a layer that sits completely off the paper is a blocking problem, and a layer that crosses the
//    trim is only a note (that is what bleed is for);
//  - every number the panel shows equals the number the engine computed;
//  - the paper choice re-measures, and "select layer" really selects.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);

// Build a document with exactly one of each problem.
const built = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.width = 800; s.doc.height = 600;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  // A tiny file (40x30) stretched to 700px wide.
  const c = document.createElement('canvas'); c.width = 40; c.height = 30;
  const cx = c.getContext('2d'); cx.fillStyle = '#1d4ed8'; cx.fillRect(0, 0, 40, 30);
  const small = c.toDataURL('image/png');
  const pic = s.addImageLayer(small, 40, 30, 'صورة صغيرة');
  pic.w = 700; pic.h = 525; pic.x = 20; pic.y = 20;
  // A font the app does not ship.
  const txt = s.addLayer('text', { text: 'عنوان', font: 'Helvetica Neue', size: 48, x: 40, y: 400, w: 400, h: 80 });
  // Completely off the paper.
  const off = s.addLayer('shape', { shape: 'rect', x: 900, y: 20, w: 100, h: 50, fill: '#111827' });
  // Crossing the trim by 4mm of paper (allowed: inside a 6mm bleed, outside a 3mm one).
  const cross = s.addLayer('shape', { shape: 'rect', x: -10, y: 300, w: 120, h: 60, fill: '#e11d48' });
  s.commit('preflight-fixture', { coalesce: false });
  return { pic: pic.id, txt: txt.id, off: off.id, cross: cross.id, layers: s.doc.layers.length };
});

// Open the panel the way a person does: the menu, then its row.
const opened = await page.evaluate(async () => {
  const ui = window.__pixexls.ui;
  ui.openSheet('menu');
  await new Promise((r) => setTimeout(r, 250));
  let row = document.querySelector('[data-open-sheet="preflight"]');
  let rows = document.querySelectorAll('[data-open-sheet]').length;
  // Beginner mode hides the machinery rows; a person reaches them by switching to expert, so do that.
  if (!row) {
    const expert = document.querySelector('[data-mode="expert"]');
    if (expert) { expert.click(); await new Promise((r) => setTimeout(r, 400)); }
    row = document.querySelector('[data-open-sheet="preflight"]');
    rows = document.querySelectorAll('[data-open-sheet]').length;
  }
  if (!row) return { ok: false, rows };
  row.click();
  await new Promise((r) => setTimeout(r, 400));
  return { ok: !!document.querySelector('#pf-run'), rows, label: (row.textContent || '').trim() };
});
check('the print preflight panel opens from the menu', opened.ok, `${opened.rows} menu rows · «${opened.label || ''}»`);

// Press the real button, then read the panel.
const ran = await page.evaluate(async () => {
  const btn = [...document.querySelectorAll('#pf-run')][0];
  btn.click();
  for (let i = 0; i < 60 && !document.querySelector('#pf-out [data-kind]'); i++) await new Promise((r) => setTimeout(r, 100));
  const cards = [...document.querySelectorAll('#pf-out [data-kind]')].map((c) => ({
    kind: c.dataset.kind, severity: c.dataset.severity,
    text: c.textContent.replace(/\s+/g, ' ').trim(),
    value: (c.querySelector('span') || {}).textContent || ''
  }));
  const head = document.querySelector('#pf-out [data-verdict]');
  return { cards, verdict: head ? head.dataset.verdict : null, counts: head ? head.querySelector('[data-counts]').dataset.counts : null };
});
const kinds = ran.cards.map((c) => c.kind);
check('the low-resolution picture is reported at its real dpi', kinds.includes('image-dpi'), ran.cards.find((c) => c.kind === 'image-dpi')?.text.slice(0, 120) || 'missing');
check('the missing font blocks the print', kinds.includes('font-missing') && ran.cards.find((c) => c.kind === 'font-missing').severity === 'error', ran.cards.find((c) => c.kind === 'font-missing')?.text.slice(0, 110) || 'missing');
check('a layer completely off the paper is an error', kinds.includes('outside-page') && ran.cards.find((c) => c.kind === 'outside-page').severity === 'error');
check('a layer crossing the trim inside the bleed is only a note', ran.cards.find((c) => c.kind === 'cuts-trim')?.severity === 'note', ran.cards.find((c) => c.kind === 'cuts-trim')?.text.slice(0, 100) || 'missing');
check('the verdict is blocked, with the counts shown', ran.verdict === 'blocked' && /^\d+\/\d+$/.test(String(ran.counts)), `${ran.verdict} · ${ran.counts}`);

// The numbers on screen must be the engine's numbers, and the engine's must be the arithmetic.
const agree = await page.evaluate(async (ids) => {
  const s = window.__pixexls.store;
  const m = await import(new URL('js/engines/preflight.js', location.href).href);
  const sizeOf = m.naturalSizer();
  const sizes = new Map();
  for (const l of s.doc.layers) if (l.type === 'raster') sizes.set(l.id, await sizeOf(l));
  const rep = m.preflight(s.doc, { paper: m.PAPER_MM.A4, bleedMm: 3, targetDpi: 300, families: ['Cairo', 'Tajawal', 'Almarai', 'Noto Kufi Arabic', 'Reem Kufi', 'Amiri', 'system', 'monospace'], natural: (l) => sizes.get(l.id) || null });
  const dpi = rep.issues.find((i) => i.kind === 'image-dpi');
  const pic = s.doc.layers.find((l) => l.id === ids.pic);
  const want = Math.round(40 / ((700 / rep.ppi) / 25.4) / 25.4);
  return { ppi: rep.ppi, dpiValue: dpi ? dpi.value : null, want, detail: dpi ? dpi.detail : '', paper: rep.paper, errors: rep.errors, warns: rep.warns };
}, built);
const shownDpi = Number((ran.cards.find((c) => c.kind === 'image-dpi')?.value || '').replace(/[^\d.-]/g, ''));
check('the panel shows the engine\'s dpi number, not a guess', shownDpi === agree.dpiValue, `panel ${shownDpi} · engine ${agree.dpiValue}`);
check('the dpi arithmetic is right for 700px of paper at this ppi', Math.abs(agree.dpiValue - 6) <= 1, `${agree.dpiValue} dpi · ppi ${agree.ppi} · ${agree.detail.slice(0, 90)}`);

// Changing the paper must re-measure: A2 halves the ppi, so the same file is even softer.
const afterA2 = await page.evaluate(async () => {
  const sel = document.querySelector('#pf-paper');
  sel.value = 'A2';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 100));
    const head = document.querySelector('#pf-out [data-verdict] p');
    if (head && /594/.test(head.textContent)) break;
  }
  const head = document.querySelector('#pf-out [data-verdict] p').textContent;
  const card = document.querySelector('#pf-out [data-kind="image-dpi"]');
  return { head: head.replace(/\s+/g, ' '), dpi: Number(((card || {}).textContent || '').replace(/[^\d]/g, '').slice(0, 3)) };
});
check('choosing another paper re-measures instead of keeping the old number', /594/.test(afterA2.head), afterA2.head.slice(0, 110));

// "Select layer" must really select — no dead button.
const picked = await page.evaluate(async () => {
  const sel = document.querySelector('#pf-paper');
  sel.value = 'A4'; sel.dispatchEvent(new Event('change', { bubbles: true }));
  for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 100)); if (document.querySelector('#pf-out .pf-pick')) break; }
  const btn = document.querySelector('#pf-out .pf-pick');
  if (!btn) return { ok: false };
  const want = btn.dataset.layer;
  btn.click();
  await new Promise((r) => setTimeout(r, 200));
  return { ok: window.__pixexls.store.doc.activeLayerId === want, want, got: window.__pixexls.store.doc.activeLayerId, label: btn.textContent };
});
check('"select layer" really moves the selection', picked.ok === true, `${picked.got} === ${picked.want} · ${picked.label}`);

// A clean document must come back clean — otherwise "ok" means nothing.
const clean = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  // A4 at 96ppi: the canvas ratio matches the paper, so nothing about the shape can complain.
  s.doc.width = 794; s.doc.height = 1123;
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  s.addLayer('shape', { shape: 'rect', x: 60, y: 60, w: 300, h: 200, fill: '#0f766e' });
  s.commit('clean-fixture', { coalesce: false });
  const m = await import(new URL('js/engines/preflight.js', location.href).href);
  const rep = m.preflight(s.doc, { paper: m.PAPER_MM.A4, bleedMm: 3, targetDpi: 300, families: ['Cairo'], natural: () => null });
  return { verdict: rep.verdict, errors: rep.errors, warns: rep.warns, issues: rep.issues.map((i) => i.kind) };
});
check('a clean document comes back clean', clean.verdict === 'ok', `${clean.verdict} · ${clean.issues.join(',') || 'no issues'}`);

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));

const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
