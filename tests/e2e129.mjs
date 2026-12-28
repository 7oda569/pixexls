// Phase 12a E2E: Information Details — the panel reads the design and reports measured numbers,
// with a cache, a time budget, a gap map and a downloadable report.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile129-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

// a design with something in it: a red shape, a text, and empty space
await page.evaluate(() => {
  const store = window.__pixexls.store;
  store.addLayer('shape', { shape: 'rect', x: 80, y: 80, w: 400, h: 200, fill: '#c0392b' });
  store.addLayer('text', { text: 'قهوة الصباح', x: 80, y: 760, w: 600, h: 120, size: 90, color: '#ffffff' });
});

// the menu opens it
const opened = await page.evaluate(async () => {
  const before = document.querySelector('#sheet-title');
  window.__pixexls.ui.openSheet('analysis');
  await new Promise((r) => setTimeout(r, 1200));
  return {
    title: (document.querySelector('#sheet-title') || {}).textContent || '',
    overview: (document.querySelector('#an-overview') || {}).textContent || '',
    status: (document.querySelector('#an-status') || {}).textContent || '',
    colors: document.querySelectorAll('#an-colors .row').length,
    geo: (document.querySelector('#an-geo') || {}).textContent || '',
    gaps: (document.querySelector('#an-gaps') || {}).textContent || '',
    map: !!document.querySelector('#an-map img')
  };
});
check('اللوحة بتفتح من القائمة وبتحلّل لوحدها', /تحليل/.test(opened.title) && /المقاس/.test(opened.overview), opened.title.trim());
check('نظرة عامة فيها المقاس وعدد الطبقات', /1080×1080/.test(opened.overview) && /الطبقات: 3/.test(opened.overview), opened.overview.split('\n')[1] || '');
check('والألوان فيها الألوان الفعلية', opened.colors >= 2, `${opened.colors} لون`);
check('والهندسة فيها الهوامش والتوازن', /الهوامش/.test(opened.geo) && /التوازن/.test(opened.geo), opened.geo.split('\n')[0] || '');
check('والفراغات فيها مناطق بإحداثيات', /gap-1/.test(opened.gaps) && /x \d+ y \d+/.test(opened.gaps), opened.gaps.split('\n')[1] || opened.gaps.slice(0, 40));
check('وخريطة الفراغات مرسومة', opened.map === true, String(opened.map));
check('والزمن مذكور في الحالة', /\d+ms/.test(opened.status), opened.status.slice(0, 60));

// second run hits the cache and says so
const cached = await page.evaluate(async () => {
  document.querySelector('#an-run').click();
  await new Promise((r) => setTimeout(r, 800));
  return document.querySelector('#an-status').textContent;
});
check('التحليل التاني بيقول من الكاش', /الكاش/.test(cached), cached.slice(0, 50));

// a change invalidates the cache
const invalidated = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const layer = store.doc.layers[0];
  store.updateLayer(layer.id, { x: 200 });
  document.querySelector('#an-run').click();
  await new Promise((r) => setTimeout(r, 1200));
  return document.querySelector('#an-status').textContent;
});
check('وتغيير التصميم بيلغي الكاش وبيحلّل تاني', /خلص في/.test(invalidated), invalidated.slice(0, 50));

// the report downloads and carries the numbers
const report = await page.evaluate(async () => {
  let captured = null;
  const realCreate = URL.createObjectURL;
  URL.createObjectURL = (blob) => { captured = blob; return realCreate(blob); };
  document.querySelector('#an-export').click();
  await new Promise((r) => setTimeout(r, 600));
  URL.createObjectURL = realCreate;
  if (!captured) return { ok: false };
  const text = await captured.text();
  return { ok: true, size: captured.size, type: captured.type, head: text.slice(0, 120), hasGaps: /الفراغات/.test(text), hasColors: /#/.test(text) };
});
check('التقرير بيتنزّل كملف markdown', report.ok === true && /markdown/.test(report.type || '') && report.size > 400, `${report.size || 0} بايت`);
check('وفيه الأقسام والأرقام', report.hasGaps === true && report.hasColors === true, (report.head || '').replace(/\n/g, ' ').slice(0, 60));

// a big design must not freeze the editor: measure a 3000px document
const perf = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  store.resizeCanvas(3000, 3000);
  const t0 = performance.now();
  const res = await import(new URL('js/engines/analysis-runner.js', location.href).href + '?t=' + Date.now());
  const out = await res.runAnalysis(store.doc, { force: true });
  return { ms: Math.round(performance.now() - t0), took: out.tookMs, px: out.pixels ? `${out.pixels.width}×${out.pixels.height}` : 'none' };
});
check('تصميم ٣٠٠٠px بيتحلل في وقت معقول ومابيجمّدش', perf.ms < 4000 && /^\d+×\d+$/.test(perf.px || ''), `${perf.ms}ms · ${perf.px}`);
check('والبكسلات المحللة محدودة بالحجم الآمن', Number((perf.px || '0x0').split('×')[0]) <= 1024, perf.px);

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
