// Edge cases a real project hits: a long name, a 4000px canvas, an empty layer. Checked at phone width
// and at desktop width, because the same name has to survive both.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
const LONG = 'تصميم بوست انستجرام لحملة القهوة المختصة لفرع وسط البلد بحجم مربع وخلفية خشبية دافئة ونسخة تانية للستوري';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setCacheEnabled(false);

const boot = async (width, height) => {
  await p.setViewport({ width, height });
  await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'load' });
  await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
  await p.reload({ waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 2400));
  await p.evaluate(() => { const x = document.querySelector('#fr-close, #first-run button'); if (x) x.click(); });
};

// ---- phone width
await boot(390, 844);
const phone = await p.evaluate(async (long) => {
  const st = window.__pixexls.store;
  st.doc.name = long;
  st.commit('doc-name');
  await new Promise((r) => setTimeout(r, 400));
  const bar = document.querySelector('.menubar, header, .topbar') || document.body;
  const save = document.querySelector('.save-state');
  const r = save ? save.getBoundingClientRect() : null;
  const cs = save ? getComputedStyle(save) : null;
  return {
    overflowX: bar.scrollWidth - bar.clientWidth,
    saveW: r ? Math.round(r.width) : 0,
    saveH: r ? Math.round(r.height) : 0,
    saveFont: cs ? cs.fontSize : '',
    nameHeld: st.doc.name.length
  };
}, LONG);
check('the name is kept whole in the document', phone.nameHeld === LONG.length, `${phone.nameHeld} chars`);
check('the top bar does not overflow sideways with a long name', phone.overflowX <= 1, `${phone.overflowX}px overflow`);
check('on a phone the save state is a dot, not a word crowding the name', phone.saveW <= 14 && phone.saveFont === '0px', `${phone.saveW}×${phone.saveH} · font ${phone.saveFont}`);

// ---- desktop width
await boot(1280, 900);
const desk = await p.evaluate(async (long) => {
  const st = window.__pixexls.store;
  st.doc.name = long;
  st.commit('doc-name');
  await new Promise((r) => setTimeout(r, 400));
  const inp = document.querySelector('.doc-name');
  const r = inp ? inp.getBoundingClientRect() : null;
  const bar = inp ? inp.closest('.brand') : null;
  const before = st.doc.layers.length;
  const t0 = performance.now();
  st.setDocument({ ...st.doc, width: 4000, height: 4000, layers: [{ id: 'bg', type: 'raster', x: 0, y: 0, w: 4000, h: 4000, ops: [{ type: 'clear' }], visible: true, name: 'خلفية' }] });
  await new Promise((res) => requestAnimationFrame(res));
  const setMs = Math.round(performance.now() - t0);
  const badge = document.querySelector('#doc-badge, .doc-badge, [data-doc-size]');
  // An empty layer must not break the frame.
  st.doc.layers.push({ id: 'empty-1', type: 'shape', x: 0, y: 0, w: 0, h: 0, fill: '#f00', visible: true, name: 'فاضي' });
  st.bus.emit('doc:changed', { reason: 'edge' });
  const t1 = performance.now();
  await new Promise((res) => requestAnimationFrame(res));
  const frameMs = Math.round(performance.now() - t1);
  return {
    nameVisible: r ? r.width > 0 : false,
    nameTruncated: inp ? inp.scrollWidth > inp.clientWidth : false,
    barOverflow: bar ? bar.scrollWidth - bar.clientWidth : 0,
    setMs, frameMs,
    badge: badge ? badge.textContent.replace(/[^\d×x]/g, '') : '',
    layers: st.doc.layers.length, before
  };
}, LONG);
check('at desktop width the name is visible and truncates inside its box', desk.nameVisible && desk.nameTruncated);
check('the name does not push the bar out of shape', desk.barOverflow <= 1, `${desk.barOverflow}px overflow`);
check('a 4000×4000 document opens quickly and the size badge says so', desk.setMs < 600 && /4000/.test(desk.badge), `${desk.setMs}ms · badge ${desk.badge}`);
check('an empty 0×0 layer does not stall the next frame', desk.frameMs < 200 && desk.layers === desk.before + 1, `${desk.frameMs}ms`);
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
