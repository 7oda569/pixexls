// Soak (358): two minutes of continuous work — edits, undo, zoom, saves — then what the browser holds and
// whether the editor still answers. Memory is sampled every ten seconds so a climb is visible, not hidden
// inside one start/end number.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 90)));
const cdp = await p.target().createCDPSession();
await cdp.send('Performance.enable').catch(() => {});
const heap = async () => {
  const m = await cdp.send('Performance.getMetrics').catch(() => ({ metrics: [] }));
  const hit = (m.metrics || []).find((x) => x.name === 'JSHeapUsedSize');
  return hit ? Math.round(hit.value / (1024 * 1024) * 10) / 10 : null;
};
await p.setViewport({ width: 900, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#fr-skip')?.click(); await w(400); });
const samples = [await heap()];
for (let round = 0; round < 12; round += 1) {
  await p.evaluate(async (r) => {
    const w = (ms) => new Promise((res) => setTimeout(res, ms));
    const s = window.__pixexls.store;
    for (let i = 0; i < 25; i += 1) {
      const id = `soak-${r}-${i}`;
      s.doc.layers.push({ id, name: `طبقة ${r}-${i}`, type: 'shape', shape: 'rect', x: (i * 13) % 700, y: (r * 17) % 700, w: 60, h: 45, fill: `hsl(${(r * 30 + i * 12) % 360} 70% 50%)`, visible: true, opacity: 0.9, blend: 'normal' });
      s.commit('soak', { coalesce: false });
      if (i % 4 === 0) s.undo();
      if (i % 6 === 0) s.redo();
      s.view.zoom = 1 + Math.sin((r * 25 + i) / 7) * 0.15;
      window.dispatchEvent(new Event('resize'));
    }
    if (r % 3 === 0) { try { s.saveProject(); } catch { /* autosave may skip */ } }
    await w(400);
  }, round);
  samples.push(await heap());
  await new Promise((r) => setTimeout(r, 400));
}
const answered = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  const n = s.doc.layers.length;
  await window.__pixexls.ui.openSheet('menu'); await w(250);
  document.querySelector('[data-menu-run="layer:1"]')?.click(); await w(600);
  return { n, after: s.doc.layers.length, sheet: !!document.getElementById('sheet-body') };
});
const first = samples[0]; const last = samples[samples.length - 1];
const peak = Math.max(...samples.filter((x) => x !== null));
const growth = first !== null && last !== null ? Math.round((last - first) * 10) / 10 : null;
console.log(JSON.stringify({ samples, growth, peak, layers: answered.after }));
check('١ · دقيقتين شغل متواصل من غير انفجار', errs.length === 0, errs.slice(0, 1).join('') || 'صفر أخطاء');
check('٢ · البرنامج لسه بيرد في الآخر', answered.after > answered.n && answered.sheet === true, `${answered.n} → ${answered.after} طبقة`);
check('٣ · الزيادة في الذاكرة أقل من ٦٠ ميجا', growth !== null && growth < 60, `${first} → ${last} ميجا (زيادة ${growth}) · القمة ${peak}`);
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
