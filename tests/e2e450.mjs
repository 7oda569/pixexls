// The layers panel: a layer you cannot name is a layer you cannot find. A long name must show (and
// truncate), the row must not spill, and the opacity must never read "%NaN".
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setCacheEnabled(false);
await p.setViewport({ width: 390, height: 844 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const x = document.querySelector('#fr-close, #first-run button'); if (x) x.click(); });

const out = await p.evaluate(async () => {
  const st = window.__pixexls.store;
  st.doc.layers.push({ id: 'L1', type: 'shape', x: 10, y: 10, w: 100, h: 100, fill: '#3a7', visible: true, name: 'تصميم بوست انستجرام لحملة القهوة المختصة لفرع وسط البلد بحجم مربع وخلفية خشبية دافئة' });
  st.doc.layers.push({ id: 'L2', type: 'shape', x: 20, y: 20, w: 100, h: 100, fill: '#a37', visible: true, name: 'a-very-long-english-layer-name-that-goes-on-and-on-for-ages-2026-final-v3' });
  st.doc.layers.push({ id: 'L3', type: 'shape', x: 30, y: 30, w: 100, h: 100, fill: '#37a', visible: true, name: 'قصير' });
  st.bus.emit('doc:changed', { reason: 'probe' });
  await new Promise((r) => setTimeout(r, 300));
  await window.__pixexls.shell.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 1100));
  const rows = [...document.querySelectorAll('.layer-item')].map((el) => {
    const meta = el.querySelector('.layer-meta');
    const name = el.querySelector('.layer-name');
    const sub = el.querySelector('.layer-sub');
    const mr = meta ? meta.getBoundingClientRect() : null;
    const nr = name ? name.getBoundingClientRect() : null;
    return {
      name: name ? name.textContent.trim() : '',
      nameW: nr ? Math.round(nr.width) : 0,
      metaW: mr ? Math.round(mr.width) : 0,
      sub: sub ? sub.textContent.trim() : '',
      rowOverflow: el.scrollWidth - el.clientWidth,
      ellipsis: name ? getComputedStyle(name).textOverflow : ''
    };
  });
  return { rows, body: document.querySelector('#sheet-body') ? document.querySelector('#sheet-body').innerText : '' };
});

check('the panel shows the layer names', out.rows.filter((r) => r.name.length > 0).length >= 4, out.rows.map((r) => r.name.slice(0, 18)).join(' · '));
check('a short name gets real room, not a squeezed column', out.rows.some((r) => r.name === 'قصير' && r.nameW >= 40), out.rows.find((r) => r.name === 'قصير') ? `${out.rows.find((r) => r.name === 'قصير').nameW}px` : 'not found');
check('a long name truncates with an ellipsis instead of vanishing', out.rows.every((r) => r.ellipsis === 'ellipsis') && out.rows.some((r) => r.name.length > 40), out.rows.map((r) => r.nameW).join(','));
check('no row spills sideways', out.rows.every((r) => r.rowOverflow <= 1), out.rows.map((r) => r.rowOverflow).join(','));
check('opacity never reads %NaN', !/NaN/.test(out.body), (out.body.match(/[^\n]*NaN[^\n]*/) || ['none'])[0]);
check('opacity reads a real percentage', /100%/.test(out.body), (out.body.match(/\d+%/g) || []).slice(0, 3).join(' '));
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
