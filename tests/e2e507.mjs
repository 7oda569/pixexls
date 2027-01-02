// Knowledge index (req. 247): every kind must carry a real row, not a placeholder zero. Knowledge comes
// from its own panel; the prompt version and the reference are written through their own engines on the
// published site, then the index is read back and searched.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setCacheEnabled(false);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 1280, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2200));

const seeded = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const s = window.__pixexls.store;
  s.doc.layers.push({ id: 'ki-2', name: 'طبقة تجربة الفهرس', type: 'shape', shape: 'rect', x: 10, y: 10, w: 100, h: 100, fill: '#2b6cb0', visible: true, opacity: 1, blend: 'normal' });
  s.commit('تجربة الفهرس', { coalesce: false }); await w(300);
  // Knowledge, from its own panel.
  await window.__pixexls.ui.openSheet('knowledge'); await w(900);
  document.querySelector('#kv-note').value = 'نسخة معرفة تجربة الفهرس';
  document.querySelector('#kv-save')?.click(); await w(1000);
  // A prompt version and a reference, through the published engines.
  const ph = await import('/pixexls/js/engines/prompt-history.js');
  const rc = await import('/pixexls/js/engines/reference-collections.js');
  const sv = ph.saveVersion('برومبت تجربة الفهرس', { idea: 'تجربة الفهرس', prompt: 'a coffee cup on a dark table, steam, soft key light' });
  const col = rc.createCollection(s.doc, 'مراجع تجربة الفهرس');
  const item = col.ok ? rc.addItem(s.doc, col.collection.id, { name: 'مرجع تجربة الفهرس', thumb: 'data:image/png;base64,iVBORw0KGgo=', analysis: { palette: [{ hex: '#2B6CB0' }] } }) : { ok: false };
  return { prompt: sv && sv.ok !== false, reference: item.ok === true, colId: col.ok ? col.collection.id : null };
});
const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  await window.__pixexls.ui.openSheet('knowledgeIndex'); await w(1000);
  document.querySelector('#ki-build')?.click(); await w(1100);
  const state = (document.querySelector('#ki-state')?.textContent || '').trim();
  const q = document.querySelector('#ki-q');
  q.value = 'الفهرس'; q.dispatchEvent(new Event('input', { bubbles: true })); await w(700);
  const rows = [...document.querySelectorAll('[data-ki-hit]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim().slice(0, 60));
  return { state, rows };
});
const num = (label) => { const m = out.state.match(new RegExp(`${label}: (\\d+)`)); return m ? Number(m[1]) : -1; };
check('١ · نسخة البرومبت اتسجلت', seeded.prompt === true);
check('٢ · المرجع اتضاف للمجموعة', seeded.reference === true, seeded.colId || '—');
check('٣ · الفهرس فيه نسخ معرفة', num('نسخة معرفة') >= 1, `العدد ${num('نسخة معرفة')}`);
check('٤ · الفهرس فيه نسخ برومبت', num('نسخة برومبت') >= 1, `العدد ${num('نسخة برومبت')}`);
check('٥ · الفهرس فيه مراجع', num('مرجع') >= 1, `العدد ${num('مرجع')}`);
check('٦ · البحث بيلاقي التلاتة بكلمة واحدة', ['نسخة معرفة', 'نسخة برومبت', 'مرجع'].every((k) => out.rows.some((r) => r.startsWith(k))), out.rows.slice(0, 3).map((r) => r.slice(0, 34)).join(' | '));
check('٧ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.evaluate(() => document.querySelector('#ki-hits')?.scrollIntoView({ block: 'center' }));
await new Promise((r) => setTimeout(r, 500));
await p.screenshot({ path: '/downloads/knowledge-kinds-0149-85.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
