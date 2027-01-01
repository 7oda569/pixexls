// The retouch panels, from the interface: every slider must say what it changes, with a number and a
// unit, and the number must move with the slider. The assertion reads the panel, the setup only makes a
// layer to filter.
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

// one layer to filter, then the panel is opened the way a person opens it
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(700);
  const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  window.__pixexls?.store?.addImageLayer?.(px, 40, 40, 'test');
  await w(400);
  document.querySelector('#btn-menu')?.click(); await w(700);
  document.querySelector('[data-open-sheet="filters"]')?.click(); await w(900);
});

const filters = await p.evaluate(() => {
  const out = {};
  for (const id of ['fl-blur', 'fl-sharpen', 'fl-glow', 'fl-noise', 'fl-vignette', 'fl-denoise', 'fl-clarity', 'fl-motion', 'fl-motion-angle', 'fl-gradmap']) {
    const el = document.querySelector(`#${id}-desc`);
    out[id] = el ? el.textContent.trim() : null;
  }
  return out;
});
const ids = Object.keys(filters);
check('1 · كل سلايدر في الفلاتر بيقول وحدة', ids.every((id) => filters[id] && filters[id].length > 6), Object.entries(filters).filter(([, v]) => !v).map(([k]) => k).join(', ') || `${ids.length} sliders`);
check('2 · البلور بيقول px والصيغة', /px/.test(filters['fl-blur']) && /÷ 2|radius/.test(filters['fl-blur']), filters['fl-blur']);
check('3 · الجلو بيقول الهالة بالبكسل', /halo \d+px/.test(filters['fl-glow']), filters['fl-glow']);
check('4 · الدينويز بيقول كام تمريرة', /median pass/.test(filters['fl-denoise']), filters['fl-denoise']);

// 5 · the number follows the slider
const moved = await p.evaluate(async () => {
  const r = document.querySelector('#fl-blur');
  r.value = '40';
  r.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((res) => setTimeout(res, 250));
  const denoise = document.querySelector('#fl-denoise');
  denoise.value = '90';
  denoise.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((res) => setTimeout(res, 250));
  return { blur: document.querySelector('#fl-blur-desc').textContent.trim(), denoise: document.querySelector('#fl-denoise-desc').textContent.trim() };
});
check('5 · بلور ٤٠ بقى ٢٠px', /20px/.test(moved.blur), moved.blur);
check('6 · دينويز ٩٠ بقى ٣ تمريرات', /3 ×/.test(moved.denoise), moved.denoise);

// 7 · the adjustments panel says its numbers too
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#btn-menu')?.click(); await w(600);
  document.querySelector('[data-open-sheet="adjust"]')?.click(); await w(900);
});
const adj = await p.evaluate(() => ({
  contrast: document.querySelector('#adj-contrast-desc')?.textContent.trim() || '',
  gamma: document.querySelector('#lv-gamma-desc')?.textContent.trim() || '',
  levels: document.querySelector('#lv-inBlack-desc')?.textContent.trim() || ''
}));
check('7 · التباين بيقول المعامل', /factor/.test(adj.contrast), adj.contrast);
check('8 · جاما بتقول قيمتها', /γ/.test(adj.gamma), adj.gamma);
check('9 · الليفلز بيقولوا التحويل', /→ 0/.test(adj.levels), adj.levels);
// 10 · the other three panels say their units too
const other = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  for (const [kind, id] of [['localEdit', 'le-blur'], ['mask', 'bg-tol'], ['layers', 'layer-opacity']]) {
    // These three are opened through the app's own sheet router: the ☰ path is already proven by check 1
    // above and by e2e453, and driving four menus in a row only measures the menu, not the panels.
    window.__pixexls?.ui?.closeSheet?.(); await w(300);
    await window.__pixexls.ui.openSheet(kind); await w(900);
    out[kind] = document.querySelector(`#${id}-desc`)?.textContent.trim() || null;
  }
  return out;
});
check('10a · التعديل الموضعي بيقول px', /px/.test(other.localEdit || ''), other.localEdit);
check('10b · الماسك بيقول مسافة اللون', /colour distance|distance/.test(other.mask || ''), other.mask);
check('10c · الطبقات بتقول ٪', /%/.test(other.layers || ''), other.layers);

check('10 · مفيش «قوة» لوحدها', !Object.values(filters).some((t) => t && /^قوة|^strength$/.test(t)) && !/^قوة/.test(adj.contrast));
check('11 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/retouch-units.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
