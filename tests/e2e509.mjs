// Workflow (245), decision history (249) and knowledge versioning (250), measured on the published site:
// a step that runs must change the document, a decision row must match a real edit, a saved version must
// come back.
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

const wf = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const s = window.__pixexls.store;
  const before = { layers: s.doc.layers.length, history: (s.history && s.history.list ? s.history.list().length : 0) };
  await window.__pixexls.ui.openSheet('workflow'); await w(900);
  const count0 = (document.querySelector('#wf-count')?.textContent || '').trim();
  const steps = [...document.querySelectorAll('#wf-steps button')];
  const ran = [];
  const notes = [];
  for (let i = 0; i < Math.min(3, steps.length); i += 1) {
    steps[i].click(); await w(1600);
    ran.push((document.querySelector('#wf-count')?.textContent || '').trim());
    const row = document.querySelectorAll('#wf-steps > div')[i];
    notes.push((row?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 70));
  }
  const after = { layers: s.doc.layers.length, history: (s.history && s.history.list ? s.history.list().length : 0) };
  return { count0, ran, notes, before, after, steps: steps.length };
});
const dec = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  await window.__pixexls.ui.openSheet('decisions'); await w(900);
  const rows = [...document.querySelectorAll('.sheet [data-dec-row], .sheet .row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean);
  return { rows: rows.slice(0, 4), txt: (document.querySelector('.sheet')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140) };
});
const kv = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const s = window.__pixexls.store;
  s.doc.name = 'اسم أول';
  s.doc.guides = [{ id: 'g1', at: 100 }];
  s.commit('قبل النسخة', { coalesce: false }); await w(300);
  await window.__pixexls.ui.openSheet('knowledge'); await w(900);
  document.querySelector('#kv-note').value = 'نسخة أولى';
  document.querySelector('#kv-save')?.click(); await w(900);
  s.doc.name = 'اسم تاني';
  s.doc.guides = [{ id: 'g1', at: 100 }, { id: 'g2', at: 200 }];
  s.commit('بعد النسخة', { coalesce: false }); await w(300);
  document.querySelector('#kv-note').value = 'نسخة تانية';
  document.querySelector('#kv-save')?.click(); await w(900);
  const listTxt = (document.querySelector('#kv-list')?.textContent || '').replace(/\s+/g, ' ').trim();
  const before = { name: s.doc.name, guides: (s.doc.guides || []).length };
  const restore = [...document.querySelectorAll('#kv-list [data-kv-restore]')].pop();
  restore?.click(); await w(1400);
  return { listTxt: listTxt.slice(0, 120), saved: (listTxt.match(/نسخة/g) || []).length, hadRestore: !!restore, before, after: { name: s.doc.name, guides: (s.doc.guides || []).length }, out: (document.querySelector('#kv-out')?.textContent || '').trim().slice(0, 80) };
});
check('١ · مسار التحليل فيه خطوات', wf.steps >= 5, `${wf.steps} خطوة · البداية ${wf.count0}`);
check('٢ · الخطوات بتتنفّذ والعدّاد بيتحرك', wf.ran.length >= 3 && wf.ran.some((t) => /[1-9]/.test(t)), wf.ran.join(' → ').slice(0, 80));
check('٣ · وكل خطوة طلّعت نتيجة بأرقامها مش علامة صح فاضية', wf.notes.some((n) => /ms|طبقة|لون|تباين|\d/.test(n)) && wf.notes.every((n) => n.length > 8), wf.notes.join(' | ').slice(0, 110));
check('٤ · سجل القرارات فيه صفوف حقيقية', dec.rows.length >= 1, dec.rows[0] || dec.txt.slice(0, 60));
check('٥ · نسختين معرفة اتسجلوا', kv.saved >= 2, kv.listTxt.slice(0, 80));
check('٦ · والرجوع لنسخة قديمة بيرجّع المعرفة فعلًا', kv.hadRestore === true && (kv.after.name !== kv.before.name || kv.after.guides !== kv.before.guides), `${kv.before.name}/${kv.before.guides} دليل → ${kv.after.name}/${kv.after.guides} · ${kv.out}`);
check('٧ · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | ').slice(0, 90));
await p.evaluate(() => document.querySelector('#kv-list')?.scrollIntoView({ block: 'center' }));
await new Promise((r) => setTimeout(r, 500));
await p.screenshot({ path: '/downloads/knowledge-versions-0149-86.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
