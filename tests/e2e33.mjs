import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5j E2E: gradients on rich text (layer.runs) + the plain path still works.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile33-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

const out = await page.evaluate(async () => {
  const { renderTextLayer } = await import(new URL('js/engines/text-engine.js', location.href).href);
  const base = (extra) => ({
    type: 'text', text: 'نص غني', font: 'sans', size: 48, color: '#ffffff', align: 'center', direction: 'rtl',
    lineHeight: 1.2, w: 400, h: 160, bold: false, italic: false, letterSpacing: 0, verticalAlign: 'middle',
    runs: [
      { start: 0, end: 3, color: '#ff0000', size: 48, font: 'sans', bold: true },
      { start: 3, end: 6, color: '#00ff00', size: 48, font: 'sans', bold: false }
    ],
    ...extra
  });
  const stats = (layer) => {
    const cv = renderTextLayer(layer);
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let minY = 1e9, maxY = -1, minX = 1e9, maxX = -1, n = 0;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      const i = (y * cv.width + x) * 4;
      if (d[i + 3] > 60) { n++; if (y < minY) minY = y; if (y > maxY) maxY = y; if (x < minX) minX = x; if (x > maxX) maxX = x; }
    }
    if (!n) return null;
    const band = (y0, y1) => {
      let sum = 0, c = 0;
      for (let y = y0; y < y1; y++) for (let x = minX; x <= maxX; x++) {
        const i = (y * cv.width + x) * 4;
        if (d[i + 3] > 60) { sum += (d[i] + d[i + 1] + d[i + 2]) / 3; c++; }
      }
      return c ? sum / c : null;
    };
    const mid = Math.round((minY + maxY) / 2);
    const hgt = maxY - minY + 1;
    const center = band(Math.round(minY + hgt * 0.4), Math.round(minY + hgt * 0.6));
    const edge = band(minY, Math.round(minY + hgt * 0.12));
    const xband = (x0, x1) => {
      let sum = 0, c = 0;
      for (let y = minY; y <= maxY; y++) for (let x = x0; x < x1; x++) {
        const i = (y * cv.width + x) * 4;
        if (d[i + 3] > 60) { sum += (d[i] + d[i + 1] + d[i + 2]) / 3; c++; }
      }
      return c ? sum / c : null;
    };
    const xEdge = xband(minX, Math.round(minX + (maxX - minX) * 0.1));
    return { pixels: n, top: band(minY, mid), bottom: band(mid, maxY + 1), center, edge, xEdge };
  };
  return {
    plain: stats(base({})),
    graded: stats(base({ gradient: { type: 'linear', angle: 90, from: '#ffffff', to: '#000000' } })),
    radial: stats(base({ gradient: { type: 'radial', from: '#ffffff', to: '#000000' } }))
  };
});

check('النص الغني بيترسم فعلًا (بكسلات)', !!out.plain && out.plain.pixels > 200, JSON.stringify(out.plain && out.plain.pixels));
check('قبل التدرج: لون النص الغني زي ما هو (فوق ≈ تحت)', !!out.plain && Math.abs(out.plain.top - out.plain.bottom) < 20,
  out.plain ? `${out.plain.top.toFixed(0)} / ${out.plain.bottom.toFixed(0)}` : 'none');
check('التدرج الخطي بيتطبّق على النص الغني', !!out.graded && Math.abs(out.graded.top - out.graded.bottom) > 10,
  out.graded ? `top=${out.graded.top.toFixed(0)} bottom=${out.graded.bottom.toFixed(0)}` : 'none');
check('اتجاه التدرج صح (فوق أفتح من تحت)', !!out.graded && out.graded.top > out.graded.bottom,
  out.graded ? `${out.graded.top.toFixed(0)} > ${out.graded.bottom.toFixed(0)}` : '');
check('التدرج الدائري كمان شغال على النص الغني (الوسط أفتح من الحرف)',
  !!out.radial && out.radial.center !== null && out.radial.xEdge !== null && (out.radial.center - out.radial.xEdge) > 15,
  out.radial ? `center=${out.radial.center?.toFixed(0)} xEdge=${out.radial.xEdge?.toFixed(0)}` : 'none');

// the real app: text layer + gradient still renders and the panel stays honest
await page.click('[data-qt="6"]');
await wait(700);
await page.click('[data-btab="gradients"]');
await wait(300);
await page.click('[data-grad="mono"]');
await wait(600);
const app = await page.evaluate(() => ({
  note: document.querySelector('#bottom-body .small-note')?.textContent || '',
  canvasHasPixels: (() => {
    const cv = document.getElementById('view');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++;
    return n;
  })()
}));
check('التطبيق نفسه لسه بيرسم النص المتدرج', app.canvasHasPixels > 500, String(app.canvasHasPixels));
check('اللوحة بتقول الهدف (مش بتدّعي حاجة تانية)', /هيتطبّق على/.test(app.note), app.note.slice(0, 40));
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/400-rich-gradient.png' });
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
