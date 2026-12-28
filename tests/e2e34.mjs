import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5k E2E: SVG export keeps rich-text runs as real tspans with their own styles.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile34-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

const out = await page.evaluate(async () => {
  const { buildSvg } = await import(new URL('js/engines/svg-writer.js', location.href).href);
  const base = (layers, extra = {}) => ({ name: 'rich', width: 400, height: 200, background: 'transparent', backgroundColor: '#ffffff', gradient: null, layers, ...extra });
  const rich = (extra = {}) => ({
    id: 'r1', type: 'text', name: 'غني', text: 'نص غني', font: 'sans', size: 48, color: '#ffffff', align: 'center',
    direction: 'rtl', lineHeight: 1.2, w: 400, h: 160, x: 0, y: 20, opacity: 1, blend: 'normal', scaleX: 1, scaleY: 1,
    rotation: 0, visible: true,
    runs: [
      { start: 0, end: 3, color: '#ff0000', size: 48, font: 'sans', bold: true },
      { start: 3, end: 6, color: '#00ff00', size: 36, font: 'sans', italic: true }
    ],
    ...extra
  });
  const plain = (extra = {}) => ({
    id: 'p1', type: 'text', name: 'بسيط', text: 'نص', font: 'sans', size: 32, color: '#123456', align: 'center',
    direction: 'rtl', lineHeight: 1.2, w: 400, h: 100, x: 0, y: 60, opacity: 1, blend: 'normal', scaleX: 1, scaleY: 1,
    rotation: 0, visible: true, ...extra
  });
  return {
    rich: buildSvg(base([rich()])),
    richGrad: buildSvg(base([rich({ gradient: { type: 'linear', angle: 90, from: '#ffffff', to: '#000000' } })])),
    plain: buildSvg(base([plain()]))
  };
});

const tspanCount = (svg) => (svg.match(/<tspan/g) || []).length;
check('النص الغني بيطلع tspans (مش نص واحد)', tspanCount(out.rich) >= 2, `${tspanCount(out.rich)} tspans`);
check('لون كل run محفوظ (#ff0000)', out.rich.includes('fill="#ff0000"'));
check('لون الـrun التاني محفوظ (#00ff00)', out.rich.includes('fill="#00ff00"'));
check('حجم الـrun التاني محفوظ (36)', /<tspan[^>]*font-size="36"/.test(out.rich));
check('السماكة (bold) محفوظة', /<tspan[^>]*font-weight="700"/.test(out.rich));
check('الميل (italic) محفوظ', /<tspan[^>]*font-style="italic"/.test(out.rich));
check('الترتيب RTL محفوظ (آخر run منطقي بيطلع الأول في الملف)', out.rich.indexOf('غني') < out.rich.indexOf('نص'));
check('التدرج بيغطي النص الغني كله', out.richGrad.includes('<linearGradient id="grad1"') &&
  (out.richGrad.match(/fill="url\(#grad1\)"/g) || []).length >= 2, `${(out.richGrad.match(/fill="url\(#grad1\)"/g) || []).length} fills`);
check('النص العادي لسه زي ما هو (لون واحد بدون أنماط runs)',
  out.plain.includes('fill="#123456"') && !/font-weight="700"/.test(out.plain) && !/font-style="italic"/.test(out.plain));

// the app itself still exports SVG cleanly
const exported = await page.evaluate(async () => {
  document.getElementById('btn-export').click();
  await new Promise((r) => setTimeout(r, 500));
  const svg = document.getElementById('ex-svg');
  if (!svg) return false;
  svg.click();
  await new Promise((r) => setTimeout(r, 1200));
  return true;
});
check('التصدير من التطبيق شغال', exported);
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
