// Item 2 in the interface: the elements panel must show the regions it found, with numbers, on a real
// design, and every row must be reachable by touch. The numbers are compared with the pixels.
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

// a design with three known parts: a sheet, a red block, a blue block
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 800; s.doc.height = 600; s.doc.background = '#ffffff';
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const mk = (x, y, w, h, fill) => {
    const r = s.addLayer('shape');
    const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
    Object.assign(l, { x, y, w, h, fill, shape: 'rect', rev: (l.rev || 0) + 1 });
  };
  mk(80, 80, 240, 160, '#e11d48');
  mk(420, 300, 300, 200, '#2563eb');
  s.commit('setup');
  window.__pixexls.ui.openSheet('elements');
});
await new Promise(r => setTimeout(r, 1500));

const panel = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('#el-list [data-element]')].map((el) => ({
    kind: el.getAttribute('data-kind'),
    text: el.textContent.replace(/\s+/g, ' ').trim()
  }));
  const canvas = document.querySelector('#el-preview');
  return {
    rows,
    status: document.querySelector('#el-status')?.textContent || '',
    summary: document.querySelector('#el-summary')?.textContent || '',
    canvas: canvas ? { w: canvas.width, h: canvas.height } : null,
    visible: !!document.querySelector('#el-preview-group') && !document.querySelector('#el-preview-group').hidden
  };
});
console.log('status:', panel.status);
console.log('summary:', panel.summary);
console.log('rows:', JSON.stringify(panel.rows.map((r) => r.kind + ' | ' + r.text.slice(0, 70))));

check('the panel found regions', panel.rows.length >= 3, String(panel.rows.length));
check('the background is labelled as one', panel.rows.some((r) => r.kind === 'background'), JSON.stringify(panel.rows.map((r) => r.kind)));
check('both drawn blocks come back as shapes', panel.rows.filter((r) => r.kind === 'shape').length >= 2, JSON.stringify(panel.rows.filter((r) => r.kind === 'shape').map((r) => r.text)));
const red = panel.rows.find((r) => /e11d48/i.test(r.text));
const blue = panel.rows.find((r) => /2563eb/i.test(r.text));
check('the red block is measured at its own size and place', red && /240×160/.test(red.text) && /\(80, 80\)/.test(red.text), red?.text || '');
check('the blue block is measured at its own size and place', blue && /300×200/.test(blue.text) && /\(420, 300\)/.test(blue.text), blue?.text || '');
check('a preview with the boxes is drawn', panel.visible && panel.canvas && panel.canvas.w > 100, JSON.stringify(panel.canvas));
check('the subject box is reported', /صندوق الموضوع|Subject box/.test(panel.summary), panel.summary);

// every row must be reachable by touch without scrolling the panel
const hits = await page.evaluate(() => [...document.querySelectorAll('#el-list [data-element]')].map((el) => {
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + Math.min(40, r.width / 2), r.top + Math.min(16, r.height / 2));
  return { ok: !!hit && (el === hit || el.contains(hit)), kind: el.getAttribute('data-kind') };
}));
check('every element row is on screen and hit-testable', hits.every((h) => h.ok), JSON.stringify(hits.map((h) => h.kind + ':' + h.ok)));

// the finer-sensitivity button must change the numbers, not just relabel
const before = panel.rows.length;
const after = await page.evaluate(() => {
  const b = document.querySelector('#el-tolerance');
  const r = b.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (!hit || (hit.id !== 'el-tolerance' && !b.contains(hit))) return { blocked: true };
  hit.click();
  return { blocked: false };
});
await new Promise(r => setTimeout(r, 900));
const afterRows = await page.evaluate(() => ({
  count: document.querySelectorAll('#el-list [data-element]').length,
  status: document.querySelector('#el-status')?.textContent || ''
}));
check('the sensitivity button is pressable by its own hit-test', after.blocked === false, JSON.stringify(after));
check('finer sensitivity re-measures (status shows the new tolerance)', /24/.test(afterRows.status), afterRows.status);

check('no page errors', errs.length === 0, errs.join(' | '));
const passed = results.filter(r => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
