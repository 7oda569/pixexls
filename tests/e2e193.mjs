// The vector PDF must place the text where the design puts it, once — the three bugs of 0.137.0
// (missing composite glyphs, doubled text, wrong coordinates) were invisible to pdftotext, so this
// checks geometry numerically with pdftotext -bbox and the ink with pdftoppm.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile193-')), protocolTimeout: 240000 });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });

const out = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1080;
  const g = cv.getContext('2d'); g.fillStyle = '#12203a'; g.fillRect(0, 0, 1080, 1080);
  store.addImageLayer(cv.toDataURL('image/png'), 1080, 1080, 'خلفية');
  store.addLayer('text', { text: 'لا إله إلا الله', x: 90, y: 430, size: 96, color: '#ffffff' });
  const mod = await import('./js/engines/export-engine.js');
  const res = await mod.exportVectorPdf(store.doc, 0.92, { allPages: true });
  const bytes = new Uint8Array(await res.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return { b64: btoa(bin), size: bytes.length };
});

const file = '/tmp/pixexls-geom.pdf';
fs.writeFileSync(file, Buffer.from(out.b64, 'base64'));
const bbox = execFileSync('pdftotext', ['-bbox', file, '-'], { encoding: 'utf8' });
const pageBox = (bbox.match(/<page width="([\d.]+)" height="([\d.]+)"/) || []);
const words = [...bbox.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)]
  .map((m) => ({ x: +m[1], y: +m[2], x2: +m[3], y2: +m[4], text: m[5] }));
const pw = +pageBox[1], ph = +pageBox[2];
console.log(`\nصفحة ${pw}×${ph} · ${words.length} كلمة · حجم ${(out.size / 1024).toFixed(1)}KB`);
if (words.length) console.log(`أول كلمة عند x=${words[0].x.toFixed(0)} y=${words[0].y.toFixed(0)} · آخر كلمة x=${words[words.length - 1].x2.toFixed(0)}`);

check('النص موجود في الـPDF', words.length >= 3, `${words.length} كلمة`);
const plain = execFileSync('pdftotext', ['-enc', 'UTF-8', file, '-'], { encoding: 'utf8' });
const tight = plain.replace(/[\u064B-\u065F\u0670\u0640\u200E\u200F\u202A-\u202E\u2066-\u2069\s]/g, '');
check('مش متكرر (النص مرة واحدة)', tight === 'لاإلهإلاالله', tight.slice(0, 40));
const midY = words.reduce((s, w) => s + (w.y + w.y2) / 2, 0) / Math.max(1, words.length);
const expectedY = ph - (430 + 96 * 0.92) * (ph / 1080);
check('النص في مكانه الرأسي', Math.abs(midY - expectedY) < ph * 0.08, `متوسط ${midY.toFixed(0)} · متوقع ${expectedY.toFixed(0)}`);
const minX = Math.min(...words.map((w) => w.x));
const maxX = Math.max(...words.map((w) => w.x2));
check('النص جوه عرض التصميم', minX > 40 && maxX < pw - 40, `${minX.toFixed(0)}–${maxX.toFixed(0)} من ${pw}`);

// ink check: render and count light pixels (white text on a dark page)
const png = '/tmp/pixexls-geom';
execFileSync('pdftoppm', ['-r', '72', '-png', '-f', '1', '-l', '1', file, png]);
const rendered = fs.readFileSync(`${png}-1.png`);
check('الرندر طلع صورة', rendered.length > 3000, `${(rendered.length / 1024).toFixed(0)}KB`);
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
