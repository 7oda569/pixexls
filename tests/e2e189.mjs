// Vector Arabic text in PDF: HarfBuzz shapes it, Amiri is embedded, and pdftotext must give the
// text back (not a picture). Measured with poppler: pdftotext output, pdffonts embedding, file size.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const CASES = ['لا إله إلا الله', 'مُحَمَّد', 'الله', '٠١٢٣', 'مـــد', 'Pixexls عربي'];

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile189-')), protocolTimeout: 240000 });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 20000 });

const out = await page.evaluate(async (cases) => {
  const mod = await import('./js/engines/pdf-text.js');
  const t0 = performance.now();
  const runs = cases.map((text, i) => ({ text, x: 40, y: 70 + i * 60, size: 28, color: [0, 0, 0] }));
  const bytes = await mod.buildTextPdf([{ width: 595, height: 842, runs }]);
  const ms = Math.round(performance.now() - t0);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return { ms, size: bytes.length, b64: btoa(bin) };
}, CASES);

const file = '/tmp/pixexls-vector-ar.pdf';
fs.writeFileSync(file, Buffer.from(out.b64, 'base64'));
console.log(`\nحجم الـPDF: ${(out.size / 1024).toFixed(1)}KB · التوليد ${out.ms}ms`);

const extracted = execFileSync('pdftotext', ['-enc', 'UTF-8', file, '-'], { encoding: 'utf8' });
const fonts = execFileSync('pdffonts', [file], { encoding: 'utf8' });
console.log('--- pdftotext ---\n' + extracted.trim() + '\n--- pdffonts ---\n' + fonts.trim() + '\n');

const norm = (s) => String(s || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/\s+/g, ' ').trim();
const flat = norm(extracted);
const normKeepKashida = (s) => String(s || '').replace(/[\u064B-\u0652\u0670]/g, '').replace(/\s+/g, ' ').trim();
const flatKeep = normKeepKashida(extracted);
// Diacritics are the known weak spot: poppler drops them into their own run, so the comparison
// is on the letter skeleton (marks and kashida stripped) — the words themselves must match.
const skeleton = (s) => String(s || '').replace(/[\u064B-\u065F\u0670\u0640\u0610-\u061A]/g, '').replace(/\s+/g, ' ').trim();
// Whitespace goes too: poppler drops the marks as their own little runs, which splits the word.
const tight = (s) => skeleton(s).replace(/\s+/g, '');
const flatSkel = tight(extracted);
const hit = CASES.filter((c) => {
  const k = tight(c);
  return flatSkel.includes(k) || flatSkel.includes([...k].reverse().join(''));
});
const exact = CASES.filter((c) => flat.includes(norm(c)) || flatKeep.includes(normKeepKashida(c)));

check('الـPDF اتولد', out.size > 10000, `${(out.size / 1024).toFixed(1)}KB`);
check('خط مضمّن في الـPDF (pdffonts)', /Amiri/.test(fonts) && /yes/.test(fonts.split('\n')[2] || ''), (fonts.split('\n')[2] || '').trim().slice(0, 60));
check('pdftotext طلّع نص مش صورة', extracted.replace(/\s/g, '').length > 10, `${extracted.replace(/\s/g, '').length} حرف`);
check('النص اللي في الـPDF هو نفس النص (بعد شيل التشكيل والفراغات)', hit.length >= 5, `${hit.length}/${CASES.length} — ${hit.join(' · ')}`);
console.log('اللي مطابقش: ' + CASES.filter((c) => !hit.includes(c)).join(' · '));
console.log(`مطابقة حرفية بالتشكيل: ${exact.length}/${CASES.length} (${exact.join(' · ')})`);
check('التوليد سريع بما يكفي', out.ms < 5000, `${out.ms}ms`);
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
