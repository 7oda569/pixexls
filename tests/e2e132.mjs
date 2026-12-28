// Phase 11 E2E: layout intelligence — thirteen measured dimensions, weights that follow the design
// type and goal, a weighted score, and the three priorities that cost the most.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile132-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const build = async (kind) => page.evaluate((k) => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  if (k === 'good') {
    s.addLayer('text', { text: 'عنوان كبير', x: 80, y: 90, w: 700, h: 140, size: 96, color: '#111111' });
    s.addLayer('text', { text: 'سطر تاني أصغر', x: 80, y: 260, w: 520, h: 60, size: 36, color: '#444444' });
    s.addLayer('shape', { shape: 'rect', x: 80, y: 700, w: 320, h: 60, fill: '#d92b2b' });
    s.addLayer('shape', { shape: 'rect', x: 640, y: 700, w: 320, h: 60, fill: '#2b4bd9' });
  } else {
    s.addLayer('text', { text: 'أ', x: 4, y: 4, w: 300, h: 40, size: 32, color: '#777777' });
    s.addLayer('text', { text: 'ب', x: 8, y: 50, w: 300, h: 40, size: 32, color: '#777777' });
    s.addLayer('text', { text: 'ج', x: 2, y: 96, w: 300, h: 40, size: 32, color: '#777777' });
    s.addLayer('shape', { shape: 'rect', x: 6, y: 140, w: 300, h: 200, fill: '#888888' });
    s.addLayer('shape', { shape: 'rect', x: 10, y: 350, w: 300, h: 200, fill: '#888888' });
  }
  s.commit('layout-test');
  return s.doc.layers.length;
}, kind);

const report = async () => page.evaluate(async () => {
  window.__pixexls.ui.openSheet('analysis');
  await new Promise((r) => setTimeout(r, 300));
  document.querySelector('#an-run').click();
  for (let i = 0; i < 40; i += 1) {
    await new Promise((r) => setTimeout(r, 150));
    const el = document.querySelector('#an-dims');
    if (el && el.children.length >= 10) break;
  }
  const dims = [...document.querySelectorAll('#an-dims > div')];
  const rows = dims.map((d) => {
    const label = d.querySelector('span')?.textContent || '';
    const weight = d.querySelector('.small-note')?.textContent || '';
    const score = d.querySelector('strong')?.textContent || '';
    return { label, weight, score };
  });
  return {
    visible: !document.querySelector('#an-layout-group').hidden,
    total: (document.querySelector('#an-score strong')?.textContent || '').trim(),
    dimCount: rows.length,
    rows,
    priorities: (document.querySelector('#an-priorities')?.textContent || '').trim(),
    chips: document.querySelectorAll('#an-type [data-type]').length,
    goals: document.querySelectorAll('#an-goal [data-goal]').length
  };
});

await build('good');
const good = await report();
check('قسم ذكاء التخطيط بيظهر', good.visible === true, String(good.visible));
check('وفيه ١٣ بُعد مقاس', good.dimCount === 13, `${good.dimCount} بُعد`);
check('والناتج رقم من ١٠٠', /^\d+$/.test(good.total) && Number(good.total) > 0 && Number(good.total) <= 100, good.total);
check('وكل بُعد مكتوب معاه وزنه', good.rows.every((r) => /وزن\s*\d+٪/.test(r.weight)), good.rows[0].weight);
check('وكل بُعد فيه درجة أو شرطة', good.rows.every((r) => /^(\d+|—)$/.test(r.score.trim())), good.rows.map((r) => r.score).join(','));
check('وأول ٣ أولويات مكتوبة', /أول ٣ أولويات/.test(good.priorities), good.priorities.slice(0, 50));
check('وفيه ٥ أنواع تصميم', good.chips === 5, String(good.chips));
check('وفيه ٤ أهداف', good.goals === 4, String(good.goals));

// Weights follow the type: the grid matters far more for a web UI than for a poster.
const weightOf = (rows, name) => Number((rows.find((r) => r.label.includes(name))?.weight || '').replace(/[^\d]/g, ''));
const gridPoster = weightOf(good.rows, 'الشبكة');
const webRows = await page.evaluate(async () => {
  document.querySelector('[data-type="web"]').click();
  await new Promise((r) => setTimeout(r, 300));
  return [...document.querySelectorAll('#an-dims > div')].map((d) => ({
    label: d.querySelector('span')?.textContent || '',
    weight: d.querySelector('.small-note')?.textContent || '',
    score: d.querySelector('strong')?.textContent || ''
  }));
});
const gridWeb = weightOf(webRows, 'الشبكة');
const marginWeb = weightOf(webRows, 'الهوامش');
const marginPoster = weightOf(good.rows, 'الهوامش');
check('وزن الشبكة بيكبر في الواجهة', gridWeb > gridPoster * 3, `بوستر ${gridPoster}٪ → ويب ${gridWeb}٪`);
check('ووزن الهوامش بيكبر في الواجهة', marginWeb > marginPoster, `${marginPoster}٪ → ${marginWeb}٪`);

// A crowded, edge-to-edge design scores lower than a composed one.
await build('bad');
const bad = await report();
check('التصميم المزدحم بياخد درجة أقل', Number(bad.total) < Number(good.total), `منظم ${good.total} → مزدحم ${bad.total}`);
const badMargins = bad.rows.find((r) => r.label.includes('الهوامش'));
check('وبيبان إن هوامشه وحشة', Number(badMargins.score) < 30, `الهوامش ${badMargins.score}`);
const badHierarchy = bad.rows.find((r) => r.label.includes('التسلسل'));
check('وبيبان إن مفيش تسلسل', Number(badHierarchy.score) <= 60, `التسلسل ${badHierarchy.score}`);

// The goal moves the weights too.
const goalShift = await page.evaluate(async () => {
  const before = document.querySelector('#an-dims').textContent;
  document.querySelector('[data-goal="identity"]').click();
  await new Promise((r) => setTimeout(r, 300));
  const after = document.querySelector('#an-dims').textContent;
  return { changed: before !== after };
});
check('تغيير الهدف بيغيّر الأوزان', goalShift.changed === true, '');

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e132.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
