// The "missing value stops the drawing" class: a layer that lost one property must still render.
// Each case deletes exactly one field from a complete layer, flattens the document, and counts ink.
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

const out = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const ex = await import(new URL('js/engines/export-engine.js', document.baseURI).href);
  const props = ['opacity', 'blend', 'rotation', 'scaleX', 'scaleY', 'visible', 'lineHeight', 'letterSpacing'];
  const ink = (doc) => {
    const c = ex.flatten(doc, { scale: 1, opaque: true });
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 100 && d[i + 3] > 40) n++;
    return n;
  };
  const build = (type) => {
    s.doc.width = 400; s.doc.height = 300; s.doc.background = '#ffffff';
    for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
    const r = s.addLayer(type);
    const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
    Object.assign(l, { x: 40, y: 40, w: 300, h: 160, rev: (l.rev || 0) + 1 });
    if (type === 'text') Object.assign(l, { size: 90, text: 'الأهلي', fill: '#111111', color: '#111111' });
    else Object.assign(l, { fill: '#111111', shape: 'rect' });
    s.commit('build');
    return l;
  };
  const rows = [];
  for (const type of ['text', 'shape']) {
    const full = build(type);
    rows.push({ type, prop: '(all present)', ink: ink(s.doc) });
    for (const p of props) {
      const l = build(type);
      const keep = l[p];
      delete l[p];
      const got = ink(s.doc);
      rows.push({ type, prop: p, ink: got, was: keep });
    }
  }
  return rows;
});
for (const r of out) {
  const ok = r.ink > 500;
  check(`${r.type} with ${r.prop} missing still draws`, ok, `ink=${r.ink}${r.was !== undefined ? ' (was ' + JSON.stringify(r.was) + ')' : ''}`);
}
check('no page errors', errs.length === 0, errs.join(' | '));
const passed = results.filter(r => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
