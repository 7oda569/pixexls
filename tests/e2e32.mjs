import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5i: SVG export must carry real gradients (defs + url(#id) fills).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- SVG output, built inside the page (the writer needs a DOM for text layout) ----
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile32-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

const svg = await page.evaluate(async () => {
  const { buildSvg } = await import(new URL('js/engines/svg-writer.js', location.href).href);
  const base = (extra = {}) => ({ name: 'grad-test', width: 200, height: 100, background: 'transparent', backgroundColor: '#ffffff', gradient: null, layers: [], ...extra });
  const shapeLayer = (grad) => ({ id: 'l1', type: 'shape', shape: 'rect', name: 'شكل', x: 10, y: 10, w: 80, h: 60, opacity: 1, blend: 'normal',
    scaleX: 1, scaleY: 1, rotation: 0, fill: '#e8b464', stroke: '#000000', strokeWidth: 0, radius: 0, visible: true, ...(grad ? { gradient: grad } : {}) });
  const textLayer = (grad) => ({ id: 'l2', type: 'text', name: 'نص', text: 'نص', font: 'sans', size: 24, color: '#ffffff', align: 'center',
    direction: 'rtl', lineHeight: 1.2, w: 120, h: 40, x: 20, y: 70, opacity: 1, blend: 'normal', scaleX: 1, scaleY: 1, rotation: 0, visible: true, ...(grad ? { gradient: grad } : {}) });
  const lin = { type: 'linear', angle: 90, from: '#a78bfa', to: '#7c3aed' };
  const rad = { type: 'radial', from: '#fda4af', to: '#9f1239' };
  return {
    plainShape: buildSvg(base({ layers: [shapeLayer(null)] })),
    gradShape: buildSvg(base({ layers: [shapeLayer(lin)] })),
    gradText: buildSvg(base({ layers: [textLayer(rad)] })),
    gradBg: buildSvg(base({ background: 'gradient', gradient: lin })),
    both: buildSvg(base({ background: 'gradient', gradient: rad, layers: [shapeLayer(lin), textLayer(rad)] }))
  };
});

check('شكل من غير تدرج بيفضل لون سادة', svg.plainShape.includes('fill="#e8b464"') && !svg.plainShape.includes('<linearGradient'));
check('الشكل المتدرج بيطلع <linearGradient> في defs', svg.gradShape.includes('<linearGradient id="grad1"'));
check('الشكل بياخد fill="url(#grad1)"', /<rect[^>]*fill="url\(#grad1\)"/.test(svg.gradShape));
check('التدرج الخطي بيحمل اللونين', svg.gradShape.includes('stop-color="#a78bfa"') && svg.gradShape.includes('stop-color="#7c3aed"'));
const m = svg.gradShape.match(/<linearGradient id="grad1" x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/);
check('اتجاه التدرج العمودي مضبوط (y من 0 لـ1)', !!m && m[2] === '0' && m[4] === '1' && m[1] === m[3], m ? m.slice(1).join(',') : 'no match');
check('النص المتدرج بيطلع <radialGradient>', svg.gradText.includes('<radialGradient id="grad1"'));
check('النص بياخد fill="url(#grad1)"', /<text[^>]*fill="url\(#grad1\)"/.test(svg.gradText));
check('خلفية المستند المتدرجة بتطلع كمان', svg.gradBg.includes('<linearGradient id="bgGrad"') && /<rect[^>]*fill="url\(#bgGrad\)"/.test(svg.gradBg));
const ids = [...svg.both.matchAll(/id="(grad\d+|bgGrad)"/g)].map((x) => x[1]);
check('الـids مش متعارضة', new Set(ids).size === ids.length, ids.join(','));

// ---- the app itself still exports SVG without errors ----
await page.click('[data-tool="shape"]');
await wait(200);
const box = await page.evaluate(() => { const r = document.getElementById('overlay').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.3, box.y + box.h * 0.3);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.6, box.y + box.h * 0.6, { steps: 10 });
await page.mouse.up();
await wait(500);
await page.click('[data-btab="gradients"]');
await wait(300);
await page.click('[data-grad="ocean"]');
await wait(500);
const exported = await page.evaluate(async () => {
  document.getElementById('btn-export').click();
  await new Promise((r) => setTimeout(r, 500));
  const svg = document.getElementById('ex-svg');
  if (!svg) return false;
  svg.click();
  await new Promise((r) => setTimeout(r, 1200));
  return true;
});
check('التصدير من التطبيق بيفتح وبيصدّر SVG', exported);
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
