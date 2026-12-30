// HTML injection sweep: every user-supplied string (layer name, document name, plugin name and
// description) must render as text in every panel — never as markup. A payload loop covers tags,
// quotes, entities, RTL+emoji and control characters.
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

const panels = ['layers', 'text', 'doc', 'plugins', 'assetSearch', 'analysis', 'assistant', 'decisions', 'history', 'versions', 'patterns', 'engines', 'tokens', 'security', 'compare', 'projects', 'export', 'share', 'issue', 'a11y', 'guide', 'about', 'menu'];

const PAYLOADS = [
  { id: 'bold', text: '<b>QA</b>', tag: 'b', literal: '<b>QA</b>' },
  { id: 'img', text: '<img src=x onerror="window.__PXX=1">', tag: 'img[src="x"]' },
  { id: 'style', text: '<style>body{display:none}</style>', tag: 'style' },
  { id: 'style-close', text: '</style><b>QA2</b>', tag: 'b' },
  { id: 'quote-script', text: '"><script>window.__PXX=2</script>', tag: 'script' },
  { id: 'quote-img', text: "'><img src=x onerror=1>", tag: 'img[src="x"]' },
  { id: 'entities', text: '&lt;b&gt; &amp; &amp;lt;', tag: 'b', literal: '&lt;b&gt; &amp; &amp;lt;' },
  { id: 'rtl-emoji', text: '<b>محمود</b> نص عربي 🎨', tag: 'b', literal: '<b>محمود</b> نص عربي 🎨' },
  { id: 'control', text: 'سطر\nجديد\tتاب', tag: null, literal: 'سطر' }
];

const leaks = [];
const literalMisses = [];
for (const payload of PAYLOADS) {
  const res = await page.evaluate(async (pl) => {
    const store = window.__pixexls.store;
    const layer = store.doc.layers[0];
    if (layer) { store.updateLayer(layer.id, { name: pl.text }, { label: 'layer-rename' }); store.commit('layer-rename'); }
    store.doc.name = pl.text;
    const P = await import(new URL('js/engines/plugin-engine.js', location.href).href);
    try { P.uninstallPlugin('qa-inject'); } catch { /* not installed */ }
    P.installPlugin({ id: 'qa-inject', name: pl.text, version: '1', description: pl.text, permissions: ['doc:read'], code: "pixexls.notify('ok')" });
    const out = [];
    for (const kind of pl.panels) {
      try { window.__pixexls.shell.ui.closeSheet?.(); } catch { /* none */ }
      try { window.__pixexls.shell.ui.openSheet(kind); } catch { continue; }
      await new Promise((r) => setTimeout(r, 420));
      const root = document.querySelector('.sheet-body') || document.body;
      // The raw payload appearing in innerHTML is the proof of injection: a correctly escaped
      // string only ever appears as entities there, and as itself in textContent.
      const html = root.innerHTML || '';
      const text = root.textContent || '';
      const markup = /[<>]/.test(pl.text);
      out.push({ kind, hits: markup && html.includes(pl.text) ? 1 : 0, shows: pl.literal ? text.includes(pl.literal) : null, hidden: getComputedStyle(document.body).display === 'none' });
    }
    return out;
  }, { ...payload, panels });
  const bad = res.filter((r) => r.hits > 0 || r.hidden);
  if (bad.length) leaks.push(`${payload.id}: ${bad.map((b) => `${b.kind}(${b.hits}${b.hidden ? ',مخفي' : ''})`).join(',')}`);
  // At least one panel must show the text exactly as typed: escaped and rendered, not swallowed.
  if (payload.literal && !res.some((r) => r.shows === true)) literalMisses.push(payload.id);
}
check('مفيش حمولة بتتحوّل لوسم في أي لوحة', leaks.length === 0, leaks.join(' | ') || `${PAYLOADS.length} حمولة × ${panels.length} لوحة`);
check('النص بيتعرض زي ما هو (مش مرتين ولا ناقص)', literalMisses.length === 0, literalMisses.join(' | ') || 'ok');

// Decision notes are user text too, and they land in an input's value attribute.
const noteLeak = await page.evaluate(async () => {
  const D = await import(new URL('js/engines/decision-log.js', location.href).href);
  const entries = D.buildLog(window.__pixexls.store);
  const key = D.noteKey(entries[entries.length - 1] || { time: 1, label: 'x' });
  D.setNote(key, '\"><img src=x onerror=1><style>body{display:none}</style>');
  window.__pixexls.shell.ui.closeSheet?.();
  window.__pixexls.shell.ui.openSheet('decisions');
  await new Promise((r) => setTimeout(r, 800));
  const body = document.querySelector('.sheet-body');
  return { imgs: body.querySelectorAll('img[src="x"]').length, styles: body.querySelectorAll('style').length, hidden: getComputedStyle(document.body).display === 'none', input: (body.querySelector('[data-dc-note]') || {}).value || '' };
});
check('ملاحظة «ليه» في سجل القرارات نضيفة', noteLeak.imgs === 0 && noteLeak.styles === 0 && !noteLeak.hidden, JSON.stringify(noteLeak).slice(0, 140));

// The plugin panel must show the name as text, not as markup.
const pluginPanel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  window.__pixexls.shell.ui.openSheet('plugins');
  await new Promise((r) => setTimeout(r, 800));
  const body = document.querySelector('.sheet-body');
  return { imgs: body.querySelectorAll('img[src="x"]').length, styles: body.querySelectorAll('style').length, text: (body.textContent || '').slice(0, 120) };
});
check('لوحة الإضافات نضيفة', pluginPanel.imgs === 0 && pluginPanel.styles === 0, JSON.stringify(pluginPanel).slice(0, 140));


// ---- Actions, not a still panel -------------------------------------------------------------
// A panel that is empty when opened cannot leak; the injection of 0.147.52 lived in the run log,
// which only fills after an action. Every surface below is written by doing the action first.
const HOSTILE2 = '<style>body{display:none}</style><img src=x onerror=1>';
const actionLeaks = await page.evaluate(async (hostile) => {
  const out = [];
  const P = await import(new URL('js/engines/plugin-engine.js', location.href).href);
  const store = window.__pixexls.store;
  const ui = window.__pixexls.shell.ui;
  // 1) install a plugin with a hostile name/description
  try { P.uninstallPlugin('qa-log'); } catch { /* none */ }
  P.installPlugin({ id: 'qa-log', name: hostile, version: hostile, description: hostile, permissions: ['doc:read'], code: "pixexls.notify('ok')" });
  P.grantPlugin('qa-log', ['doc:read']);
  // 2) open the panel (first paint) — the log renders from stored lines
  ui.closeSheet?.(); ui.openSheet('plugins');
  await new Promise((r) => setTimeout(r, 700));
  let log = document.getElementById('pl-log');
  out.push({ surface: 'pl-log@open', found: !!document.getElementById('pl-log'), leak: !!(log && (log.querySelector('style') || log.querySelector('img'))), hidden: getComputedStyle(document.body).display === 'none', text: (log?.textContent || '').slice(0, 40) });
  // 3) run it, which writes new log lines
  const row = document.querySelector('[data-plugin="qa-log"] [data-run]');
  row?.click();
  await new Promise((r) => setTimeout(r, 900));
  log = document.getElementById('pl-log');
  out.push({ surface: 'pl-log@run', found: !!document.getElementById('pl-log'), leak: !!(log && (log.querySelector('style') || log.querySelector('img'))), hidden: getComputedStyle(document.body).display === 'none', text: (log?.textContent || '').slice(0, 60) });
  // 4) rename a layer through the real field in the layers panel
  ui.closeSheet?.(); ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 700));
  const input = document.getElementById('layer-rename');
  if (input) { input.value = hostile; input.dispatchEvent(new Event('input', { bubbles: true })); }
  await new Promise((r) => setTimeout(r, 400));
  const body = document.querySelector('.sheet-body');
  out.push({ surface: 'layer-rename', found: !!input, leak: !!body.querySelector('style, img[src="x"]'), hidden: getComputedStyle(document.body).display === 'none', text: (store.doc.layers[0]?.name || '').slice(0, 30) });
  // 5) save a version with a hostile label and open compare (it renders labels into options)
  const v = await store.createVersion(hostile).catch(() => null);
  ui.closeSheet?.(); ui.openSheet('compare');
  await new Promise((r) => setTimeout(r, 800));
  const cmp = document.querySelector('.sheet-body');
  out.push({ surface: 'compare-options', found: !!document.querySelector('.sheet-body select option'), leak: !!cmp.querySelector('style, img[src="x"]'), hidden: getComputedStyle(document.body).display === 'none', text: '' });
  return out;
}, HOSTILE2);
// A surface that is not in the build cannot be tested — and must not pass by default.
const missing = actionLeaks.filter((r) => r.found === false).map((r) => r.surface);
check('كل سطح في الاختبار موجود فعلًا في البناء', missing.length === 0, missing.join(',') || actionLeaks.map((r) => r.surface).join(' · '));
const bad = actionLeaks.filter((r) => r.leak || r.hidden);
check('الأسطح اللي بتتملا بأكشن نضيفة', bad.length === 0, bad.length ? JSON.stringify(bad) : actionLeaks.map((r) => r.surface).join(' · '));
// The log must SHOW the payload as characters (that is correct text rendering) and must not have
// created an element from it — the second half is what the leak check above already proves.
const runLog = actionLeaks.find((r) => r.surface === 'pl-log@run');
check('سجل التشغيل بيعرض الاسم كنص مش كوسم', !!runLog && /<style>/.test(runLog.text) && !runLog.leak, runLog ? runLog.text.slice(0, 60) : 'no log');


// Mobile layout has its own surfaces (the gradient tab builds its own markup). Same payload, 390 wide.
const mobile = await page.evaluate(async (hostile) => {
  const store = window.__pixexls.store;
  // A real layer, not the backdrop: the backdrop is the one case the panel names itself, and the
  // payload has to travel through the layer name for this test to mean anything.
  const made = store.addLayer('shape', { name: hostile });
  if (made) { store.setActiveLayer(made.id); store.commit('layer-rename'); }
  return !!made;
}, '<style>body{display:none}</style>');
await page.setViewport({ width: 390, height: 844 });
await wait(600);
const mobileLeak = await page.evaluate(async () => {
  const out = [];
  const taps = ['#mg-open', '#m-gradients', '[data-mtab="gradients"]'];
  for (const sel of taps) {
    const el = document.querySelector(sel);
    if (el) { el.click(); await new Promise((r) => setTimeout(r, 500)); }
  }
  await new Promise((r) => setTimeout(r, 400));
  const panel = document.querySelector('.mgrad-target') || document.querySelector('.mgrad-grid');
  out.push({ styles: document.querySelectorAll('style').length, hidden: getComputedStyle(document.body).display === 'none', foundPanel: !!panel, shownName: (document.querySelector('.mgrad-target')?.textContent || '').slice(0, 40) });
  return out;
});
// The panel has to be on screen for this to mean anything: a missing panel would pass silently.
check('لوحة التدرجات على الموبايل مفتوحة ومابنيتأثرش بالاسم الخبيث', mobile === true && mobileLeak.every((r) => r.foundPanel && r.styles === 0 && !r.hidden), JSON.stringify(mobileLeak));
await page.setViewport({ width: 1280, height: 900 });
await wait(400);
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');

console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
