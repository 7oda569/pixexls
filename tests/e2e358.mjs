// Item 1 — the eight metrics. A deliberately bad design must be caught, and a clean one must come
// back with zero warnings (a detector that flags everything is useless). Numbers are read from the
// engine, and the panel is read from the UI only to prove it renders and shows the same verdict.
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

// ---------- the two designs, built as documents and measured by the engine ----------
const out = await page.evaluate(async () => {
  const mod = await import(new URL('js/engines/design-metrics.js', document.baseURI).href);

  const good = {
    width: 1080, height: 1080, background: '#0b1220',
    layers: [
      { id: 'g1', type: 'shape', x: 80, y: 80, w: 920, h: 120, fill: '#0b1220' },
      { id: 'g2', type: 'text', x: 80, y: 200, w: 920, h: 96, size: 64, fill: '#ffffff', text: 'الأهلي × الزمالك' },
      { id: 'g3', type: 'text', x: 80, y: 316, w: 920, h: 48, size: 32, fill: '#cbd5e1', text: '٣٠ ديسمبر ٢٠٢٦ · استاد القاهرة' },
      { id: 'g4', type: 'shape', x: 80, y: 400, w: 920, h: 400, fill: '#1e293b' },
      { id: 'g5', type: 'text', x: 80, y: 836, w: 920, h: 32, size: 16, fill: '#94a3b8', text: 'التذاكر من ١٠٠ جنيه' },
      { id: 'g6', type: 'shape', x: 80, y: 904, w: 920, h: 96, fill: '#e11d48' }
    ]
  };
  const bad = {
    width: 1080, height: 1080, background: '#8a8a8a',
    layers: [
      { id: 'b1', type: 'text', x: 0, y: 12, w: 700, h: 40, size: 24, fill: '#9a9a9a', text: 'الأهلي × الزمالك' },
      { id: 'b2', type: 'text', x: 313, y: 197, w: 500, h: 40, size: 24, fill: '#8f8f8f', text: 'استاد القاهرة' },
      { id: 'b3', type: 'shape', x: 87, y: 402, w: 300, h: 200, fill: '#4a4a4a' },
      { id: 'b4', type: 'text', x: 640, y: 611, w: 400, h: 40, size: 24, fill: '#888888', text: 'التذاكر من ١٠٠ جنيه' },
      { id: 'b5', type: 'shape', x: 1013, y: 980, w: 60, h: 90, fill: '#3a3a3a' }
    ]
  };
  const g = mod.measureDesign(good);
  const b = mod.measureDesign(bad);
  return {
    good: { verdict: g.verdict, warnings: g.warnings, ids: g.warningIds, metrics: g.metrics.map(m => ({ id: m.id, status: m.status, value: m.value, detail: m.detail })) },
    bad: { verdict: b.verdict, warnings: b.warnings, ids: b.warningIds, metrics: b.metrics.map(m => ({ id: m.id, status: m.status, value: m.value, detail: m.detail })) },
    count: mod.METRIC_IDS.length
  };
});

check('eight metrics exist', out.count === 8, String(out.count));
check('the bad design is caught', out.bad.verdict === 'major' && out.bad.warnings >= 4, `${out.bad.warnings} warnings: ${out.bad.ids.join(',')}`);
for (const id of ['hierarchy', 'contrast', 'margins', 'alignment', 'spacing']) {
  check(`bad design flags ${id}`, out.bad.ids.includes(id), out.bad.metrics.find(m => m.id === id)?.detail || '');
}
check('density is not a false alarm on a light layout', out.bad.metrics.find(m => m.id === 'density').status === 'ok', out.bad.metrics.find(m => m.id === 'density').detail);
check('the clean design gets zero warnings', out.good.warnings === 0, `${out.good.warnings}: ${out.good.ids.join(',')} ${out.good.metrics.filter(m => m.status !== 'ok').map(m => m.id + '=' + m.detail).join(' | ')}`);

// ---------- the panel: open it, read the numbers off the screen ----------
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 1080; s.doc.height = 1080;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const mkText = (x, y, w, size, fill, text) => {
    const r = s.addLayer('text');
    const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
    l.x = x; l.y = y; l.w = w; l.h = size * 1.4; l.size = size; l.fill = fill; l.text = text; l.rev = (l.rev || 0) + 1;
    return l.id;
  };
  mkText(80, 200, 920, 64, '#ffffff', 'الأهلي × الزمالك');
  mkText(80, 340, 920, 32, '#cbd5e1', '٣٠ ديسمبر ٢٠٢٦');
  mkText(80, 440, 920, 16, '#94a3b8', 'استاد القاهرة');
  s.commit('setup');
  window.__pixexls.ui.openSheet('metrics');
});
await new Promise(r => setTimeout(r, 1200));
const panel = await page.evaluate(() => {
  const host = document.querySelector('#dm-out');
  const rows = [...document.querySelectorAll('#dm-out [data-metric]')].map((el) => ({
    id: el.getAttribute('data-metric'), status: el.getAttribute('data-status'), text: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 120)
  }));
  const visible = host ? host.getBoundingClientRect().height > 40 : false;
  const button = !!document.querySelector('#dm-run');
  const btnRect = document.querySelector('#dm-run')?.getBoundingClientRect();
  const hit = btnRect ? document.elementFromPoint(btnRect.left + btnRect.width / 2, btnRect.top + btnRect.height / 2)?.id : null;
  return { rows, visible, button, hit, head: document.querySelector('#dm-out h3')?.textContent || '' };
});
check('the panel renders all eight rows', panel.rows.length === 8, panel.rows.map(r => r.id).join(','));
check('every row carries a number', panel.rows.every(r => /\d/.test(r.text)), panel.rows.map(r => r.text.slice(0, 40)).join(' | '));
check('the measure button is pressable by its own hit-test', panel.hit === 'dm-run', String(panel.hit));
check('the verdict line is on screen', /النتيجة|Verdict/.test(panel.head), panel.head);

check('no page errors', errs.length === 0, errs.join(' | '));
const passed = results.filter(r => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
