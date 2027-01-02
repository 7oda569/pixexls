// GPU compatibility (239): a machine with no WebGL at all. The 3D parts may not work there — what must not
// happen is a blank panel, a dead button, or a broken editor. Measured with the browser's 3D turned off.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-webgl', '--disable-3d-apis', '--disable-webgl2'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 100)));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2800));
const noGl = await p.evaluate(() => {
  const c = document.createElement('canvas');
  return { webgl: !!c.getContext('webgl'), webgl2: !!c.getContext('webgl2') };
});
check('٠ · المتصفح فعلًا من غير WebGL', noGl.webgl === false && noGl.webgl2 === false, JSON.stringify(noGl));

const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(500);
  const s = window.__pixexls.store;
  const before = s.doc.layers.length;
  await window.__pixexls.ui.openSheet('menu'); await w(250);
  document.querySelector('[data-menu-run="layer:1"]')?.click(); await w(700);
  const after = s.doc.layers.length;
  // The 3D panel: it may say it cannot run here, but it must say something.
  await window.__pixexls.ui.openSheet('scene3d'); await w(1200);
  const body = document.querySelector('#sheet-body');
  const text = (body?.textContent || '').replace(/\s+/g, ' ').trim();
  // Press the button that actually adds the object — a shape chip only selects a shape.
  document.querySelector('#sd-add')?.click(); await w(1600);
  const note = (document.querySelector('#sd-note')?.textContent || '').trim();
  return { before, after, panelText: text.slice(0, 160), panelChars: text.length, note };
});
check('١ · المحرر العادي شغال من غير GPU', out.after > out.before, `${out.before} → ${out.after} طبقة`);
check('٢ · ولوحة الـ3D بتقول حاجة مفهومة', out.panelChars > 20, out.panelText.slice(0, 60));
check('٢ب · ولما تحاول تضيف مجسم بتقول إن WebGL مش موجود', /WebGL/i.test(out.note), out.note || 'مفيش رسالة');
check('٣ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 120));
await p.screenshot({ path: '/downloads/no-webgl-0149-73.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
